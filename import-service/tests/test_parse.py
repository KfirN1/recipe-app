"""Uses the same sample pages as the TypeScript tests, so both importers must agree on them."""

import json
from pathlib import Path

import pytest

from app.parse import (
    find_recipe,
    parse_duration,
    parse_instagram,
    parse_instructions,
    parse_page,
    parse_tiktok,
    parse_yield,
    pick_image,
    split_ingredient,
)

FIXTURES = Path(__file__).parents[2] / "supabase/functions/import-recipe/fixtures"


def fixture(name: str) -> str:
    return (FIXTURES / name).read_text(encoding="utf-8")


def test_recipe_inside_graph():
    draft = parse_page(fixture("wordpress-yoast-graph.html"), "https://shira-bakes.co.il/chocolate-cake/")
    assert draft == {
        "title": "עוגת שוקולד בחושה",
        "source_type": "website",
        "source_url": "https://shira-bakes.co.il/chocolate-cake/",
        "description": "עוגת שוקולד עסיסית שמכינים בקערה אחת, בלי מיקסר.",
        "ingredients": [
            {"amount": "2 כוסות", "name": "קמח"},
            {"amount": "1 וחצי כוסות", "name": "סוכר"},
            {"amount": "¾ כוס", "name": "קקאו"},
            {"amount": "200 גרם", "name": "חמאה מומסת"},
            {"amount": "3", "name": "ביצים"},
            {"name": "קורט מלח"},
        ],
        "steps": [
            "מחממים תנור ל-180 מעלות.",
            "מערבבים בקערה את כל היבשים.",
            'מוסיפים חמאה וביצים ומערבבים עד לקבלת בלילה "חלקה".',
            "אופים 40 דקות.",
        ],
        "servings": 12,
        "prep_minutes": 15,
        "cook_minutes": 40,
        "tags": ["עוגה", "שוקולד", "קל להכנה"],
        "image_url": "https://shira-bakes.co.il/wp-content/uploads/2026/03/cake-1200x1200.jpg",
        "parsed_by": "structured",
    }


def test_sections_and_total_time():
    draft = parse_page(fixture("array-sections.html"), "https://www.bigfood.example/recipes/shakshuka")
    assert draft["title"] == "Weeknight Shakshuka"
    assert draft["steps"] == [
        "For the sauce:",
        "Heat the oil in a large skillet.",
        "Add onion and cook until soft, about 8 minutes.",
        "Stir in tomatoes and cumin; simmer 30 minutes.",
        "To finish:",
        "Make 6 wells and crack in the eggs.",
        "Cover and cook until the whites are set.",
    ]
    assert (draft["prep_minutes"], draft["cook_minutes"], draft["servings"]) == (10, 55, 4)
    assert draft["image_url"] == "https://static.bigfood.example/shakshuka-16x9.jpg"


def test_instructions_as_one_string():
    draft = parse_page(fixture("string-instructions.html"), "https://savta.example/hummus")
    assert draft["steps"] == [
        "משרים את החומוס ללילה עם הסודה.",
        "מבשלים כשעתיים עד שהגרגרים רכים מאוד.",
        "טוחנים עם הטחינה, השום והלימון.",
        "מגישים עם שמן זית.",
    ]
    assert (draft["servings"], draft["prep_minutes"], draft["cook_minutes"]) == (6, None, 120)
    assert draft["image_url"] == "https://savta.example/img/hummus-large.jpg"


def test_page_without_recipe_data():
    draft = parse_page(fixture("og-only.html"), "https://smallblog.example/lemon-bars")
    assert draft["title"] == "Grandma's Lemon Bars"
    assert draft["caption"] == draft["description"] == "Tangy, buttery lemon bars."
    assert draft["image_url"] == "https://cdn.smallblog.example/lemon-bars.webp"
    assert draft["parsed_by"] == "none"


def test_empty_page_is_titled_after_the_site():
    assert parse_page("<html></html>", "https://www.food.example/x")["title"] == "מתכון מ-food.example"


def test_instagram():
    draft = parse_instagram(fixture("instagram.html"), "https://www.instagram.com/p/ABC123/")
    assert draft["title"] == "פסטה ברוטב עגבניות בעשר דקות 🍝"
    assert draft["image_url"] == "https://scontent.cdninstagram.com/v/t51.2885-15/123_n.jpg?stp=dst-jpg"


def test_instagram_caption_loses_the_likes_and_quotes():
    page = '<meta property="og:description" content="2,345 likes, 61 comments - noa on May 3, 2026: &quot;מצרכים:\n1 ביצה&quot;. ">'
    assert parse_instagram(page, "https://www.instagram.com/p/A/")["caption"] == "מצרכים:\n1 ביצה"


def test_tiktok():
    draft = parse_tiktok(json.loads(fixture("tiktok-oembed.json")), "https://www.tiktok.com/@x/video/1")
    assert draft["title"] == "פנקייקים אווריריים ב-5 דקות 🥞"
    assert "מצרכים" in draft["caption"]
    assert draft["description"].endswith("מאת @cookwithdana בטיקטוק")
    assert parse_tiktok({"title": "#fyp", "author_unique_id": "x"}, "https://t.example")["title"] == "מתכון מטיקטוק של @x"
    assert parse_tiktok({}, "https://t.example")["title"] == "מתכון מטיקטוק"


@pytest.mark.parametrize(
    "value, minutes",
    [("PT1H30M", 90), ("P0DT0H45M", 45), ("P1DT2H", 1560), ("PT0.5H", 30), ("PT90S", 2), ("pt20m", 20), ("25", 25),
     (10, 10), ("PT", None), ("P", None), ("PT1.2.3H", None), ("20 minutes", None), (None, None)],
)
def test_durations(value, minutes):
    assert parse_duration(value) == minutes


@pytest.mark.parametrize("value, servings", [("4-6 מנות", 4), (["8", "8 servings"], 8), (3, 3), ("a few", None), ("0", None), (None, None)])
def test_yield(value, servings):
    assert parse_yield(value) == servings


@pytest.mark.parametrize(
    "line, amount, name",
    [("חצי כוס שמן", "חצי כוס", "שמן"), ("1½ cups milk", "1½ cups", "milk"), ("1 1/2 cups milk", "1 1/2 cups", "milk"),
     ("2-3 שיני שום", "2-3", "שיני שום"), ("120 מ״ל שמן זית", "120 מ״ל", "שמן זית"), ("2 גרידת לימון", "2", "גרידת לימון"),
     ("חציל גדול", None, "חציל גדול"), ("salt to taste", None, "salt to taste")],
)
def test_ingredients(line, amount, name):
    assert split_ingredient(line) == ({"amount": amount, "name": name} if amount else {"name": name})


def test_mixed_instructions():
    assert parse_instructions(["Mix.", {"@type": "HowToStep", "text": "Bake."}]) == ["Mix.", "Bake."]
    assert parse_instructions("<ol><li>Step 1. Boil</li><li>Step 2. Drain</li></ol>") == ["Boil", "Drain"]
    assert parse_instructions(None) == []


def test_find_recipe_and_images():
    assert find_recipe({"@graph": [{"@type": "http://schema.org/Recipe", "name": "x"}]})["name"] == "x"
    assert find_recipe({"@type": "WebPage"}) is None
    assert pick_image(["", "b.jpg"], "https://site.example/r/1") == "https://site.example/r/b.jpg"
    assert pick_image("javascript:alert(1)", "https://site.example/") is None
