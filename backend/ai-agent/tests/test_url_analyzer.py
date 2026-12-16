from unittest.mock import MagicMock
import httpx
import pytest

from src.guardrails.safety import GuardrailViolation
from src.schemas.opportunity import OpportunitySchema, OpportunityType
from src.services.url_analyzer import (
    PageOpportunityDetection,
    analyze_url_or_text,
    fetch_public_webpage_text,
    infer_source_name,
    validate_public_url,
)


def test_validate_public_url_blocks_ssrf_targets():
    with pytest.raises(GuardrailViolation) as exc_scheme:
        validate_public_url("file:///etc/passwd")
    assert exc_scheme.value.rule == "INVALID_URL"

    with pytest.raises(GuardrailViolation) as exc_local:
        validate_public_url("http://localhost:8000/health")
    assert exc_local.value.rule == "SSRF_BLOCKED"

    with pytest.raises(GuardrailViolation) as exc_private:
        validate_public_url(
            "https://internal.example.com/admin",
            resolver=lambda _: ["10.0.0.5"],
        )
    assert exc_private.value.rule == "SSRF_BLOCKED"

    with pytest.raises(GuardrailViolation) as exc_meta:
        validate_public_url(
            "http://169.254.169.254/latest/meta-data",
            resolver=lambda _: ["169.254.169.254"],
        )
    assert exc_meta.value.rule == "SSRF_BLOCKED"

    assert (
        validate_public_url(
            "https://jobs.example.com/backend",
            resolver=lambda _: ["93.184.216.34"],
        )
        == "https://jobs.example.com/backend"
    )


def test_fetch_public_webpage_text_blocks_ssrf_redirects_and_login_walls():
    def redirect_to_internal_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            status_code=302,
            headers={"location": "http://127.0.0.1:8000/secret"},
        )

    client_redirect = httpx.Client(
        transport=httpx.MockTransport(redirect_to_internal_handler)
    )
    with pytest.raises(GuardrailViolation) as exc_redir:
        fetch_public_webpage_text(
            "https://public.example.com/job",
            client=client_redirect,
            resolver=lambda _: ["93.184.216.34"],
        )
    assert exc_redir.value.rule == "SSRF_BLOCKED"

    def blocked_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(status_code=999, text="Request denied")

    client_blocked = httpx.Client(transport=httpx.MockTransport(blocked_handler))
    with pytest.raises(GuardrailViolation) as exc_wall:
        fetch_public_webpage_text(
            "https://linkedin.com/jobs/view/123",
            client=client_blocked,
            resolver=lambda _: ["93.184.216.34"],
        )
    assert exc_wall.value.rule == "ACCESS_BLOCKED"


def test_infer_source_name():
    assert infer_source_name(None) == "pasted-text"
    assert infer_source_name("https://t.me/s/freelance_ethio/100") == "telegram"
    assert infer_source_name("https://www.linkedin.com/jobs/view/1") == "linkedin"
    assert infer_source_name("https://careers.acme.org/intern") == "url"


def test_fetch_public_webpage_text_rejects_bare_telegram_channel_and_fetches_embed_post():
    with pytest.raises(GuardrailViolation) as exc_chan:
        fetch_public_webpage_text(
            "https://t.me/freelance_ethio",
            resolver=lambda _: ["149.154.167.99"],
        )
    assert exc_chan.value.rule == "ACCESS_BLOCKED"
    assert "Sources" in str(exc_chan.value)

    seen_urls: list[str] = []

    def telegram_embed_handler(request: httpx.Request) -> httpx.Response:
        seen_urls.append(str(request.url))
        return httpx.Response(
            status_code=200,
            headers={"content-type": "text/html; charset=utf-8"},
            text="""
            <div class="tgme_widget_message" data-post="freelance_ethio/108508">
              <div class="tgme_widget_message_author"><a class="tgme_widget_message_owner_name" href="https://t.me/freelance_ethio"><span>Afriwork</span></a></div>
              <div class="tgme_widget_message_text">Job Title: Backend Engineering Intern. Python, FastAPI, SQLite. Apply before December 20, 2026.</div>
              <a class="tgme_widget_message_date" href="https://t.me/freelance_ethio/108508"><time datetime="2026-12-05T06:45:13+00:00">06:45</time></a>
            </div>
            """,
        )

    client_tg = httpx.Client(transport=httpx.MockTransport(telegram_embed_handler))
    final_url, cleaned = fetch_public_webpage_text(
        "https://t.me/freelance_ethio/108508",
        client=client_tg,
        resolver=lambda _: ["149.154.167.99"],
    )
    assert final_url == "https://t.me/freelance_ethio/108508"
    assert seen_urls == ["https://t.me/freelance_ethio/108508?embed=1&mode=tme"]
    assert "Backend Engineering Intern" in cleaned


def test_analyze_url_or_text_handles_non_job_and_valid_job():
    mock_client = MagicMock()

    non_job_resp = MagicMock()
    non_job_resp.text = PageOpportunityDetection(
        is_opportunity=False,
        reason="This page is a company blog post, not a job listing.",
        opportunity=None,
    ).model_dump_json()
    mock_client.models.generate_content.return_value = non_job_resp

    res_non_job = analyze_url_or_text(
        raw_text="Welcome to our company news blog! Today we launched a new logo.",
        client=mock_client,
    )
    assert res_non_job.is_opportunity is False
    assert res_non_job.opportunity is None

    opp = OpportunitySchema(
        title="Backend Python Intern",
        organization="AfriTech",
        opportunity_type=OpportunityType.INTERNSHIP,
        deadline="2026-12-30",
        is_remote=False,
        location="Addis Ababa",
        mandatory_skills=["Python", "SQL"],
        target_graduation_years=[2027],
    )
    job_resp = MagicMock()
    job_resp.text = PageOpportunityDetection(
        is_opportunity=True,
        reason="Detected Backend Python Intern posting at AfriTech.",
        opportunity=opp,
    ).model_dump_json()
    mock_client.models.generate_content.return_value = job_resp

    res_job = analyze_url_or_text(
        url="https://t.me/s/afriwork_channel/42",
        raw_text="AfriTech is hiring a Backend Python Intern in Addis Ababa. Skills: Python, SQL.",
        client=mock_client,
        resolver=lambda _: ["93.184.216.34"],
    )
    assert res_job.is_opportunity is True
    assert res_job.source_name == "telegram"
    assert res_job.source_url == "https://t.me/s/afriwork_channel/42"
    assert res_job.opportunity is not None
    assert "AfriTech is hiring" in (res_job.opportunity.description_summary or "")
