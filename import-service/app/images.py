"""Copies a recipe's image into the user's Supabase storage folder (links to site images expire)."""

import logging
import os
import uuid

import httpx

from .errors import ImportFailed
from .fetch import fetch

EXTENSIONS = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
BUCKET = "recipe-images"
log = logging.getLogger("uvicorn.error")


async def copy_image(client: httpx.AsyncClient, image_url: str, authorization: str) -> str | None:
    """Returns the path in the bucket, or None: a recipe without an image is still worth importing.

    The upload uses the user's own token, so the storage policies apply to it.
    """
    supabase_url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    if not supabase_url:
        return None
    headers = {"Authorization": authorization, "apikey": os.environ.get("SUPABASE_ANON_KEY", "")}
    try:
        user = await client.get(f"{supabase_url}/auth/v1/user", headers=headers)
        user.raise_for_status()
        image = await fetch(client, image_url, "image/webp,image/jpeg,image/png;q=0.9")
        extension = EXTENSIONS.get(image.content_type)
        if image.status != 200 or not extension or not image.body:
            return None
        path = f"{user.json()['id']}/{uuid.uuid4()}.{extension}"
        upload = await client.post(
            f"{supabase_url}/storage/v1/object/{BUCKET}/{path}",
            headers=headers | {"Content-Type": image.content_type},
            content=image.body,
        )
        upload.raise_for_status()
        return path
    except (httpx.HTTPError, ImportFailed, ValueError, KeyError) as error:
        log.warning("image not copied: %r", error)
        return None
