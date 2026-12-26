"""Turns a recipe page into a draft. Pure functions: no network access.

Most recipe sites embed the recipe as schema.org JSON-LD, so that is read first. When there is
none, the draft has only a title, an image and a `caption`, and the app looks for a recipe in the
caption with the same rules it uses for text that the user pastes.
"""

import html
import json
import math
import re
from typing import Any
from urllib.parse import urljoin, urlsplit

from bs4 import BeautifulSoup

MAX_ROWS = 100

# ───────────── text ─────────────


def clean_text(value: Any, limit: int = 5000) -> str:
    """Strips tags, decodes entities and collapses whitespace."""
    if isinstance(value, bool) or not isinstance(value, (str, int, float)):
        return ""
    text = html.unescape(re.sub(r"<[^>]*>", " ", str(value)))
    text = re.sub(r"\s+", " ", text).strip()
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def clean_lines(value: str) -> list[str]:
    """Like clean_text, but keeps the line breaks (for instructions given as one string)."""
    text = re.sub(r"<br\s*/?>|</(?:p|li|div|h\d)>", "\n", value, flags=re.I)
    return [line for line in map(clean_text, text.splitlines()) if line]


def as_list(value: Any) -> list:
    if value is None:
        return []
    return value if isinstance(value, list) else [value]


def short_title(text: str) -> str:
    """At most 80 characters, cut between words."""
    text = text.strip()
    if len(text) <= 80:
        return text
    cut = text[:80]
    return (cut[: cut.rfind(" ")] if cut.rfind(" ") > 40 else cut).rstrip() + "…"


def without_hashtags(text: str) -> str:
    return clean_text(re.sub(r"#[^\s#]+", "", text))


def fallback_title(url: str) -> str:
    return f"מתכון מ-{(urlsplit(url).hostname or '').removeprefix('www.')}"


# ───────────── numbers ─────────────

DURATION = re.compile(
    r"P(?:(?P<weeks>[\d.]+)W)?(?:(?P<days>[\d.]+)D)?"
    r"(?:T(?:(?P<hours>[\d.]+)H)?(?:(?P<minutes>[\d.]+)M)?(?:(?P<seconds>[\d.]+)S)?)?"
)
IN_MINUTES = {"weeks": 7 * 24 * 60, "days": 24 * 60, "hours": 60, "minutes": 1, "seconds": 1 / 60}


def parse_duration(value: Any) -> int | None:
    """ISO-8601 duration to whole minutes: "PT1H30M" is 90. A bare number is already minutes."""
    text = str(value).strip().upper().replace(",", ".")
    try:
        if re.fullmatch(r"\d+", text):
            minutes = float(text)
        else:
            match = DURATION.fullmatch(text)
            parts = {k: float(v) for k, v in match.groupdict().items() if v} if match else {}
            if not parts:
                return None
            minutes = sum(IN_MINUTES[unit] * amount for unit, amount in parts.items())
    except ValueError:  # something like "PT1.2.3H"
        return None
    minutes = math.floor(minutes + 0.5)
    return minutes if minutes <= 10000 else None


def parse_yield(value: Any) -> int | None:
    """The first number in recipeYield: 4, "4-6 servings" or ["4", "4 servings"] are all 4."""
    for item in as_list(value):
        match = re.search(r"\d+", str(item))
        if match:
            servings = int(match[0])
            return servings if 1 <= servings <= 1000 else None
    return None


# ───────────── ingredients and steps ─────────────

UNITS = """
כוסות כוס כפות כף כפיות כפית גרמים גרם גר׳ גר' גר ג׳ ג' ק"ג ק״ג קג קילו מ"ל מ״ל מל מיליליטר ליטרים ליטר
יחידות יחידה חבילות חבילה שקיות שקית קופסאות קופסה פחית פחיות שיניים שן קורט צרור אגודה פרוסות פרוסה מקלות מקל
cups cup tablespoons tablespoon tbsp tbs teaspoons teaspoon tsp grams gram g kilograms kg ml milliliters l
liters litres oz ounces ounce lb lbs pounds pound pinch cloves clove cans can packages package sticks stick
slices slice
""".split()
NUMBER = r"\d+(?:[.,]\d+)?"
QUANTITY = (
    rf"(?:\d+\s*[½¼¾⅓⅔⅛]|[½¼¾⅓⅔⅛]|\d+/\d+|{NUMBER}(?:\s*[-–]\s*{NUMBER})?(?:\s+\d+/\d+)?)(?:\s+ו(?:חצי|רבע))?"
    r"|חצי|רבע|שליש"
)
INGREDIENT = re.compile(
    rf"(?P<amount>(?:{QUANTITY})(?:\s*(?:{'|'.join(map(re.escape, UNITS))})(?=[\s.,]|$))?)\.?\s+(?P<name>.+)",
    re.I,
)
STEP_NUMBER = re.compile(r"^(?:(?:step|שלב)\s*)?\d+[.):]\s+", re.I)


def split_ingredient(raw: str) -> dict:
    """ "2 כוסות קמח" becomes an amount and a name. A line that has no quantity stays whole."""
    text = clean_text(raw, 300)
    match = INGREDIENT.fullmatch(text)
    return match.groupdict() if match else {"name": text}


def types_of(node: dict) -> set[str]:
    """@type can be a string or a list, with or without the "http://schema.org/" prefix."""
    return {re.split(r"[/#]", t)[-1].lower() for t in as_list(node.get("@type")) if isinstance(t, str)}


def parse_instructions(value: Any) -> list[str]:
    """recipeInstructions: a string, a list of strings, HowToStep objects or HowToSection objects."""
    sections = [n for n in as_list(value) if isinstance(n, dict) and "howtosection" in types_of(n)]
    steps: list[str] = []

    def visit(node: Any, depth: int = 0) -> None:
        if depth > 5:
            return
        if isinstance(node, str):
            steps.extend(clean_lines(node))
        elif isinstance(node, list):
            for item in node:
                visit(item, depth + 1)
        elif isinstance(node, dict):
            if "itemListElement" in node and not node.get("text"):
                name = clean_text(node.get("name"), 200)
                if name and len(sections) > 1:
                    steps.append(name.rstrip(":") + ":")
                visit(node["itemListElement"], depth + 1)
            else:
                steps.append(clean_text(node.get("text") or node.get("name") or node.get("description"), 2000))

    visit(value)
    return [step for step in (STEP_NUMBER.sub("", s) for s in steps) if step][:MAX_ROWS]


# ───────────── JSON-LD and meta tags ─────────────


def find_recipe(node: Any, depth: int = 0) -> dict | None:
    """Searches for an object of type Recipe, which may be nested in @graph, a list, mainEntity..."""
    if depth > 6:
        return None
    if isinstance(node, dict):
        if "recipe" in types_of(node):
            return node
        node = [node.get(k) for k in ("@graph", "mainEntity", "mainEntityOfPage", "itemListElement", "item")]
    if isinstance(node, list):
        for item in node:
            if recipe := find_recipe(item, depth + 1):
                return recipe
    return None


def recipe_in(soup: BeautifulSoup) -> dict | None:
    for script in soup.find_all("script", type="application/ld+json"):
        try:
            # strict=False accepts raw line breaks inside strings, which some sites have.
            data = json.loads(script.get_text(), strict=False)
        except (ValueError, RecursionError):
            continue
        if recipe := find_recipe(data):
            return recipe
    return None


def meta_tags(soup: BeautifulSoup) -> dict[str, str]:
    tags: dict[str, str] = {}
    for tag in soup.find_all("meta", content=True):
        key = tag.get("property") or tag.get("name")
        if key:
            tags.setdefault(key.lower(), tag["content"])
    return tags


def pick_image(value: Any, base: str) -> str | None:
    """The first usable image of a string, an ImageObject, or a list of them, as an absolute URL."""
    for item in as_list(value):
        if isinstance(item, dict):
            item = item.get("url") or item.get("contentUrl")
        if isinstance(item, str) and item.strip():
            try:
                url = urljoin(base, html.unescape(item.strip()))
            except ValueError:
                continue
            if url.startswith(("http://", "https://")):
                return url
    return None


def parse_tags(value: Any) -> list[str]:
    words = [clean_text(w) for k in as_list(value) if isinstance(k, str) for w in k.split(",")]
    return list(dict.fromkeys(w for w in words if 0 < len(w) <= 30))[:8]


# ───────────── drafts ─────────────


def parse_page(page: str, url: str) -> dict:
    """The HTML of a recipe site to a draft."""
    soup = BeautifulSoup(page, "html.parser")
    meta = meta_tags(soup)
    description = meta.get("og:description") or meta.get("description") or meta.get("twitter:description") or ""
    og_image = pick_image(meta.get("og:image:secure_url") or meta.get("og:image") or meta.get("twitter:image"), url)
    title = clean_text(meta.get("og:title") or meta.get("twitter:title") or (soup.title and soup.title.get_text()), 200)
    draft = {"title": title or fallback_title(url), "source_type": "website", "source_url": url}

    recipe = recipe_in(soup)
    if recipe is None:
        return draft | {
            "description": clean_text(description) or None,
            "image_url": og_image,
            "caption": description or None,
            "parsed_by": "none",
        }

    prep, cook = parse_duration(recipe.get("prepTime")), parse_duration(recipe.get("cookTime"))
    total = parse_duration(recipe.get("totalTime"))
    if cook is None and total is not None:
        cook = max(0, total - (prep or 0)) or None
    ingredients = as_list(recipe.get("recipeIngredient") or recipe.get("ingredients"))
    ingredients = [split_ingredient(i) for i in ingredients if isinstance(i, str) and clean_text(i)]
    return draft | {
        "title": clean_text(recipe.get("name") or recipe.get("headline"), 200) or draft["title"],
        "description": clean_text(recipe.get("description")) or clean_text(description) or None,
        "ingredients": ingredients[:MAX_ROWS],
        "steps": parse_instructions(recipe.get("recipeInstructions")),
        "servings": parse_yield(recipe.get("recipeYield")),
        "prep_minutes": prep,
        "cook_minutes": cook,
        "tags": parse_tags(recipe.get("keywords")),
        "image_url": pick_image(recipe.get("image"), url) or og_image,
        "parsed_by": "structured",
    }


def parse_instagram(page: str, url: str) -> dict:
    """Instagram has no recipe data, only a caption in the meta tags."""
    meta = meta_tags(BeautifulSoup(page, "html.parser"))
    raw = meta.get("og:description", "")
    # '1,234 likes, 56 comments - user on December 1, 2026: "caption"'
    if re.match(r"[\d.,KM\s]+(?:likes?|לייקים)", raw, re.I):
        raw = raw.partition(":")[2].strip()
        raw = re.sub(r"[\"”]\.?\s*$", "", re.sub(r"^[\"“]", "", raw)).strip()
    # 'Chef Noa on Instagram: "caption"'
    quoted = re.search(r"on Instagram:\s*[\"“](.+?)[\"”]?\s*$", meta.get("og:title", ""), re.S)
    first_line = quoted[1].splitlines()[0] if quoted else ""
    return {
        "title": short_title(without_hashtags(first_line)) or "מתכון מאינסטגרם",
        "source_type": "instagram",
        "source_url": url,
        "description": clean_text(raw) or None,
        "image_url": pick_image(meta.get("og:image"), url),
        "caption": raw or None,
        "parsed_by": "none",
    }


def parse_tiktok(oembed: dict, url: str) -> dict:
    """TikTok's official oEmbed answer: the video's caption is in `title`."""
    caption = html.unescape(str(oembed.get("title") or "")).strip()
    author = clean_text(oembed.get("author_unique_id") or oembed.get("author_name"), 100)
    first_line = next(filter(None, map(without_hashtags, caption.splitlines())), "")
    credit = f"מאת @{author} בטיקטוק" if author else ""
    return {
        "title": short_title(first_line) or (f"מתכון מטיקטוק של @{author}" if author else "מתכון מטיקטוק"),
        "source_type": "tiktok",
        "source_url": url,
        "description": "\n\n".join(filter(None, [caption, credit]))[:5000] or None,
        "image_url": pick_image(oembed.get("thumbnail_url"), url),
        "caption": caption or None,
        "parsed_by": "none",
    }
