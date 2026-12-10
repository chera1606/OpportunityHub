import httpx
import pytest

from src.collectors.sources import RssFeedSource, TelegramChannelSource
from src.guardrails.safety import GuardrailViolation
from src.security.url_guard import fetch_public_text, safe_parse_xml, validate_public_url
from src.services.url_analyzer import MAX_FETCH_BYTES, fetch_public_webpage_text


def test_validate_public_url_blocks_private_ips_and_non_standard_ports():
    for bad_url in [
        "http://127.0.0.1/rss",
        "http://169.254.169.254/latest/meta-data",
        "http://[::1]/rss",
        "https://public.example.com:6379/rss",
    ]:
        with pytest.raises(GuardrailViolation) as exc:
            validate_public_url(bad_url, resolver=lambda _: ["93.184.216.34"])
        assert exc.value.rule == "SSRF_BLOCKED"


def test_fetch_public_text_blocks_redirect_to_private_ip():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            302,
            headers={"location": "http://127.0.0.1/internal-secret"},
        )

    client = httpx.Client(transport=httpx.MockTransport(handler))
    with pytest.raises(GuardrailViolation) as exc:
        fetch_public_text(
            "https://public.example.com/feed.xml",
            client=client,
            resolver=lambda host: ["127.0.0.1"] if host == "127.0.0.1" else ["93.184.216.34"],
        )
    assert exc.value.rule == "SSRF_BLOCKED"


def test_fetch_public_text_blocks_oversized_response():
    big_payload = b"x" * 2048

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=big_payload, headers={"content-type": "text/xml"})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    with pytest.raises(GuardrailViolation) as exc:
        fetch_public_text(
            "https://public.example.com/feed.xml",
            max_bytes=1024,
            client=client,
            resolver=lambda _: ["93.184.216.34"],
        )
    assert exc.value.rule == "RESPONSE_TOO_LARGE"


def test_safe_parse_xml_blocks_billion_laughs_and_doctype():
    billion_laughs = """<?xml version="1.0"?>
    <!DOCTYPE lolz [
      <!ENTITY lol "lol">
      <!ENTITY lol2 "&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;">
    ]>
    <rss><channel><item><title>&lol2;</title></item></channel></rss>
    """
    with pytest.raises(GuardrailViolation) as exc:
        safe_parse_xml(billion_laughs)
    assert exc.value.rule == "UNSAFE_XML"

    with pytest.raises(GuardrailViolation) as exc2:
        RssFeedSource(feed_url="https://example.com/rss").parse_xml(billion_laughs)
    assert exc2.value.rule == "UNSAFE_XML"


def test_rss_and_telegram_sources_block_ssrf_urls():
    rss = RssFeedSource(feed_url="http://169.254.169.254/latest/meta-data")
    with pytest.raises(GuardrailViolation) as rss_exc:
        rss.fetch_posts()
    assert rss_exc.value.rule == "SSRF_BLOCKED"

    tg = TelegramChannelSource(channel_url="https://t.me/s/test_channel")
    tg.channel_url = "http://127.0.0.1:8000/health"
    with pytest.raises(GuardrailViolation) as tg_exc:
        tg.fetch_posts()
    assert tg_exc.value.rule == "SSRF_BLOCKED"


def test_fetch_public_text_pins_resolved_ip_and_sni_to_prevent_dns_rebinding():
    seen_requests: list[tuple[str, str, object]] = []
    dns_calls = 0

    def flaky_resolver(host: str) -> list[str]:
        nonlocal dns_calls
        dns_calls += 1
        # First lookup returns public IP; second would rebind to 127.0.0.1 if called again!
        return ["93.184.216.34"] if dns_calls == 1 else ["127.0.0.1"]

    def handler(request: httpx.Request) -> httpx.Response:
        seen_requests.append(
            (
                str(request.url),
                request.headers.get("host", ""),
                request.extensions.get("sni_hostname"),
            )
        )
        return httpx.Response(200, text="<rss></rss>", headers={"content-type": "text/xml"})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    final_url, _, body = fetch_public_text(
        "https://jobs.example.com/feed.xml",
        client=client,
        resolver=flaky_resolver,
        pin_dns=True,
    )

    assert dns_calls == 1
    assert final_url == "https://jobs.example.com/feed.xml"
    assert body == "<rss></rss>"
    assert seen_requests == [
        ("https://93.184.216.34/feed.xml", "jobs.example.com", "jobs.example.com")
    ]


def test_fetch_public_webpage_text_streams_and_caps_oversized_page():
    oversized_html = ("<html><body><p>" + ("A" * (MAX_FETCH_BYTES + 50_000)) + "</p></body></html>").encode("utf-8")

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=oversized_html, headers={"content-type": "text/html"})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    _, cleaned = fetch_public_webpage_text(
        "https://jobs.example.com/role",
        client=client,
        resolver=lambda _: ["93.184.216.34"],
        pin_dns=True,
    )
    assert len(cleaned) <= MAX_FETCH_BYTES
