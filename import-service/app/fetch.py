"""Downloads pages that users paste, without letting them reach our own network (SSRF)."""

import asyncio
import ipaddress
import socket
from dataclasses import dataclass
from urllib.parse import urljoin, urlsplit

import httpx

from .errors import ImportFailed

MAX_REDIRECTS = 3
MAX_BYTES = 3 * 1024 * 1024
TIMEOUT_SECONDS = 8
USER_AGENT = "Mozilla/5.0 (compatible; RecipeImporter/1.0; +https://kfirn1.github.io/recipe-app/)"
# NAT64 addresses can lead back to private IPv4 addresses.
NAT64 = ipaddress.ip_network("64:ff9b::/96")


@dataclass
class Page:
    url: str
    status: int
    content_type: str
    body: bytes
    charset: str = "utf-8"

    @property
    def text(self) -> str:
        try:
            return self.body.decode(self.charset, errors="replace")
        except LookupError:  # the site declared a charset that does not exist
            return self.body.decode("utf-8", errors="replace")


def check_url(url: str) -> str:
    """Checks the form of a URL and returns its host. The host's address is checked separately."""
    try:
        parts = urlsplit(url)
        host, port = parts.hostname, parts.port
    except ValueError:
        raise ImportFailed("invalid_url")
    if not parts.scheme or (parts.scheme in ("http", "https") and not host):
        raise ImportFailed("invalid_url")
    if (
        parts.scheme not in ("http", "https")
        or parts.username is not None
        or port not in (None, 80, 443)
        or len(url) > 2000
    ):
        raise ImportFailed("blocked_url")
    return host


def is_public_ip(address: str) -> bool:
    ip = ipaddress.ip_address(address.split("%")[0])
    if ip.version == 6 and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    if ip.version == 6 and ip in NAT64:
        return False
    return ip.is_global and not ip.is_multicast


async def assert_public_host(host: str) -> None:
    """Resolves the host and refuses it if any of its addresses is private, loopback, etc.

    httpx resolves the name again when it connects, so a DNS server that changes its answer in
    between is not covered. That is acceptable here because the service only listens locally.
    """
    try:
        found = await asyncio.get_running_loop().getaddrinfo(host, None, type=socket.SOCK_STREAM)
    except (socket.gaierror, UnicodeError):
        raise ImportFailed("fetch_failed", 502)
    if not all(is_public_ip(item[4][0]) for item in found):
        raise ImportFailed("blocked_url")


async def fetch(client: httpx.AsyncClient, url: str, accept: str = "text/html") -> Page:
    """GET with a total time limit, a size limit, and a check of every redirect."""
    try:
        async with asyncio.timeout(TIMEOUT_SECONDS):
            for _ in range(MAX_REDIRECTS + 1):
                await assert_public_host(check_url(url))
                headers = {"User-Agent": USER_AGENT, "Accept": accept, "Accept-Language": "he,en;q=0.8"}
                async with client.stream("GET", url, headers=headers, follow_redirects=False) as response:
                    location = response.headers.get("location")
                    if response.is_redirect and location:
                        url = urljoin(url, location)
                        continue
                    return Page(
                        url=url,
                        status=response.status_code,
                        content_type=response.headers.get("content-type", "").split(";")[0].strip().lower(),
                        body=await read_limited(response),
                        charset=response.charset_encoding or "utf-8",
                    )
            raise ImportFailed("too_many_redirects", 502)
    except (TimeoutError, httpx.TimeoutException):
        raise ImportFailed("timeout", 504)
    except (httpx.HTTPError, httpx.InvalidURL):
        raise ImportFailed("fetch_failed", 502)


async def read_limited(response: httpx.Response) -> bytes:
    body = bytearray()
    async for chunk in response.aiter_bytes():
        body += chunk
        if len(body) > MAX_BYTES:
            raise ImportFailed("too_large", 413)
    return bytes(body)
