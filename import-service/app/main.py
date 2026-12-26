"""Recipe import service: POST /api/import {"url": "..."} returns a draft of the recipe."""

import json
import re
from typing import Annotated
from urllib.parse import urlencode, urlsplit

import httpx
from fastapi import Depends, FastAPI, Header, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from .errors import ImportFailed
from .fetch import check_url, fetch
from .images import copy_image
from .parse import parse_instagram, parse_page, parse_tiktok

app = FastAPI(title="Recipe import service", docs_url="/api/docs", openapi_url="/api/openapi.json")


class ImportRequest(BaseModel):
    url: str


class Ingredient(BaseModel):
    name: str
    amount: str | None = None


class Draft(BaseModel):
    """Matches RecipeDraft in recipe-app/src/lib/types.ts, plus `caption`."""

    title: str
    source_type: str
    source_url: str
    description: str | None = None
    ingredients: list[Ingredient] = []
    steps: list[str] = []
    servings: int | None = None
    prep_minutes: int | None = None
    cook_minutes: int | None = None
    tags: list[str] = []
    image_path: str | None = None
    parsed_by: str
    # Free text that may contain a recipe. The app parses it.
    caption: str | None = None


async def http_client():
    async with httpx.AsyncClient(timeout=10) as client:
        yield client


@app.exception_handler(ImportFailed)
async def import_failed(_: Request, error: ImportFailed) -> JSONResponse:
    return JSONResponse({"error": error.code}, error.status)


@app.exception_handler(RequestValidationError)
async def invalid_request(_: Request, __: RequestValidationError) -> JSONResponse:
    return JSONResponse({"error": "invalid_url"}, 400)


@app.get("/api/health")
async def health() -> dict:
    return {"status": "ok"}


@app.post("/api/import", response_model=Draft, response_model_exclude_none=True)
async def import_recipe(
    body: ImportRequest,
    client: Annotated[httpx.AsyncClient, Depends(http_client)],
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    url = body.url.strip()
    host = check_url(url)
    if is_site(host, "tiktok.com"):
        draft = await import_tiktok(client, url)
    elif is_site(host, "instagram.com") or host == "instagr.am":
        draft = await import_instagram(client, url)
    else:
        page = await fetch(client, url)
        if page.status != 200:
            raise ImportFailed("not_found" if page.status == 404 else "fetch_failed", 502)
        draft = parse_page(page.text, page.url)

    image_url = draft.pop("image_url", None)
    if image_url and authorization:
        draft["image_path"] = await copy_image(client, image_url, authorization)
    return draft


def is_site(host: str, domain: str) -> bool:
    return host == domain or host.endswith("." + domain)


async def import_tiktok(client: httpx.AsyncClient, url: str) -> dict:
    """Uses TikTok's official oEmbed API. A failure still gives a draft that keeps the link."""
    if re.match(r"(vm|vt)\.", urlsplit(url).hostname or ""):
        try:  # a short link: find the video it leads to
            final = (await fetch(client, url)).url
            if is_site(check_url(final), "tiktok.com"):
                url = final.partition("?")[0]
        except ImportFailed:
            pass  # oEmbed often accepts the short link too
    try:
        answer = await fetch(client, "https://www.tiktok.com/oembed?" + urlencode({"url": url}), "application/json")
        data = json.loads(answer.text) if answer.status == 200 else {}
    except (ImportFailed, ValueError):
        data = {}
    return parse_tiktok(data if isinstance(data, dict) else {}, url)


async def import_instagram(client: httpx.AsyncClient, url: str) -> dict:
    """Instagram often refuses. The draft then has only the link, and the user can paste the text."""
    try:
        page = await fetch(client, url)
        return parse_instagram(page.text if page.status == 200 else "", url)
    except ImportFailed:
        return parse_instagram("", url)
