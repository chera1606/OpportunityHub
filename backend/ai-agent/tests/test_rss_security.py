import httpx
import pytest

from src.collectors.sources import RssFeedSource, TelegramChannelSource
from src.guardrails.safety import GuardrailViolation
from src.security.url_guard import fetch_public_text, safe_parse_xml, validate_public_url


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
