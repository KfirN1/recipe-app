"""The HTTP side: the endpoint, the SSRF guard and the image copy. No real network access."""

import httpx
import pytest
from fastapi.testclient import TestClient

from app import fetch as fetch_module
from app.main import app, http_client

RECIPE = '<script type="application/ld+json">{"@type": "Recipe", "name": "Soup", "image": "/soup.jpg"}</script>'


@pytest.fixture
def api(monkeypatch):
    """A client for our API, and a function that sets how the outside world answers."""
    handler = {}

    async def client():
        async with httpx.AsyncClient(transport=httpx.MockTransport(lambda request: handler["f"](request))) as c:
            yield c

    async def public_unless_numeric(host):
        if host.endswith(".example") or host.endswith("tiktok.com"):
            return
        await real_check(host)

    real_check = fetch_module.assert_public_host
    monkeypatch.setattr(fetch_module, "assert_public_host", public_unless_numeric)
    app.dependency_overrides[http_client] = client
    yield TestClient(app), lambda f: handler.update(f=f)
    app.dependency_overrides.clear()


def post(client, url, **kwargs):
    return client.post("/api/import", json={"url": url}, **kwargs)


def test_imports_a_page_and_follows_redirects(api):
    client, world = api
    world(lambda r: httpx.Response(200, html=RECIPE) if r.url.path == "/new" else httpx.Response(301, headers={"location": "/new"}))
    response = post(client, " https://food.example/old ")
    assert response.status_code == 200
    assert response.json()["title"] == "Soup"
    assert response.json()["source_url"] == "https://food.example/new"
    assert "image_path" not in response.json()


@pytest.mark.parametrize(
    "url, code",
    [("not a url", "invalid_url"), ("", "invalid_url"), ("ftp://food.example/", "blocked_url"),
     ("https://user:pw@food.example/", "blocked_url"), ("https://food.example:8443/", "blocked_url"),
     ("http://127.0.0.1/", "blocked_url"), ("http://2130706433/", "blocked_url"), ("http://[::1]/", "blocked_url"),
     ("http://169.254.169.254/latest/meta-data/", "blocked_url"), ("http://localhost/", "blocked_url")],
)
def test_refuses_bad_and_internal_addresses(api, url, code):
    client, world = api
    world(lambda r: pytest.fail(f"requested {r.url}"))
    response = post(client, url)
    assert (response.status_code, response.json()) == (400, {"error": code})


def test_refuses_a_redirect_to_an_internal_address(api):
    client, world = api
    world(lambda r: httpx.Response(302, headers={"location": "http://10.0.0.5/admin"}))
    assert post(client, "https://food.example/").json() == {"error": "blocked_url"}


def test_error_codes(api):
    client, world = api
    world(lambda r: httpx.Response(404))
    assert post(client, "https://food.example/").json() == {"error": "not_found"}
    world(lambda r: httpx.Response(403))
    assert post(client, "https://food.example/").json() == {"error": "fetch_failed"}
    world(lambda r: httpx.Response(302, headers={"location": "/again"}))
    assert post(client, "https://food.example/").json() == {"error": "too_many_redirects"}
    world(lambda r: httpx.Response(200, content=b"x" * (fetch_module.MAX_BYTES + 1)))
    assert post(client, "https://food.example/").json() == {"error": "too_large"}


def test_tiktok_that_refuses_keeps_the_link(api):
    client, world = api
    world(lambda r: httpx.Response(500))
    draft = post(client, "https://www.tiktok.com/@x/video/1").json()
    assert (draft["title"], draft["source_url"]) == ("מתכון מטיקטוק", "https://www.tiktok.com/@x/video/1")


def test_copies_the_image_with_the_users_token(api, monkeypatch):
    client, world = api
    monkeypatch.setenv("SUPABASE_URL", "https://db.example")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "public-key")
    uploads = []

    def answer(request):
        if request.url.path == "/auth/v1/user":
            return httpx.Response(200, json={"id": "user-1"})
        if request.url.path == "/soup.jpg":
            assert "authorization" not in request.headers  # the token must not leak to the recipe site
            return httpx.Response(200, content=b"jpeg", headers={"content-type": "image/jpeg"})
        if request.method == "POST":
            uploads.append(request)
            return httpx.Response(200, json={})
        return httpx.Response(200, html=RECIPE)

    world(answer)
    path = post(client, "https://food.example/soup", headers={"Authorization": "Bearer t"}).json()["image_path"]
    assert path.startswith("user-1/") and path.endswith(".jpg")
    assert uploads[0].url.path == f"/storage/v1/object/recipe-images/{path}"
    assert uploads[0].headers["authorization"] == "Bearer t"


@pytest.mark.parametrize("ip", ["10.1.2.3", "100.64.0.1", "0.0.0.0", "224.0.0.1", "192.168.1.1", "::", "fd00::5", "fe80::1%eth0",
                                "::ffff:127.0.0.1", "64:ff9b::a00:1", "ff02::1", "2001:db8::1"])
def test_private_ips(ip):
    assert not fetch_module.is_public_ip(ip)


@pytest.mark.parametrize("ip", ["8.8.8.8", "172.32.0.1", "2606:4700::1111", "::ffff:8.8.8.8"])
def test_public_ips(ip):
    assert fetch_module.is_public_ip(ip)
