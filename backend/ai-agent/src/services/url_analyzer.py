import ipaddress
import os
import socket
from pathlib import Path
import threading
import time
from typing import Callable, Iterator, Optional
from urllib.parse import urljoin, urlparse
import uuid

from dotenv import load_dotenv
from google import genai
from google.genai import types
import httpx
from pydantic import BaseModel, Field

from src.collectors.sources import (
    TelegramChannelSource,
    clean_html_to_text,
    is_telegram_channel_url,
    normalize_telegram_post_url,
)
from src.guardrails.safety import GuardrailViolation, validate_scraped_text
from src.schemas.assessment import AssessmentResult
from src.schemas.opportunity import OpportunitySchema
from src.schemas.profile import CandidateProfile
from src.schemas.stream import (
    DoneEvent,
    StartEvent,
    StepEvent,
    StreamEvent,
)
from src.services.assessment_service import assess_candidate_for_opportunity
from src.services.extractor import (
    EXTRACTION_SYSTEM_RULES,
    finalize_extracted_opportunity,
)
from src.tools.opportunity_search import default_vector_store, get_embedding
from src.vectorstore.opportunity_store import OpportunityVectorStore

_env_path = Path(__file__).resolve().parent.parent.parent / ".env"
if _env_path.exists():
    load_dotenv(dotenv_path=_env_path)
else:
    load_dotenv()

MAX_FETCH_BYTES = 512_000
MAX_REDIRECTS = 3
BLOCKED_HTTP_STATUSES = {401, 403, 429, 999}


class PageOpportunityDetection(BaseModel):
    """Structured classification + extraction result for a webpage or pasted post."""

    is_opportunity: bool = Field(
        description="True only if the text contains a real job, internship, scholarship, or fellowship posting."
    )
    reason: str = Field(
        description="Short explanation of what was detected or why no opportunity was found."
    )
    opportunity: Optional[OpportunitySchema] = Field(
        default=None,
        description="Extracted opportunity details when is_opportunity is True, else None.",
    )


class UrlAnalysisResponse(BaseModel):
    """Full result returned for a submitted job URL or pasted LinkedIn/Telegram text."""

    is_opportunity: bool
    reason: str
    source_name: str
    source_url: Optional[str] = None
    opportunity: Optional[OpportunitySchema] = None
    assessment: Optional[AssessmentResult] = None
    indexed: bool = False


def validate_public_url(
    url: str,
    resolver: Optional[Callable[[str], list[str]]] = None,
) -> str:
    """
    Validates that a user-submitted URL uses http/https and does not resolve
    to loopback, private LAN, or cloud metadata IP addresses (SSRF protection).
    """
    cleaned = url.strip()
    if not cleaned:
        raise GuardrailViolation("INVALID_URL", "URL cannot be empty.")

    parsed = urlparse(cleaned)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise GuardrailViolation(
            "INVALID_URL",
            "Only valid http:// or https:// URLs are supported.",
        )

    hostname = parsed.hostname.lower()
    if hostname in {"localhost"} or hostname.endswith((".local", ".internal")):
        raise GuardrailViolation(
            "SSRF_BLOCKED",
            "Access to internal or loopback hostnames is blocked.",
        )

    stripped_host = hostname.strip("[]")
    try:
        literal_ip = ipaddress.ip_address(stripped_host)
        resolved_ips = [str(literal_ip)]
    except ValueError:
        if resolver is not None:
            resolved_ips = resolver(hostname)
        else:
            try:
                addr_info = socket.getaddrinfo(hostname, None)
                resolved_ips = [info[4][0] for info in addr_info if info[4]]
            except socket.gaierror as exc:
                raise GuardrailViolation(
                    "INVALID_URL",
                    f"Could not resolve hostname '{hostname}'.",
                ) from exc

    if not resolved_ips:
        raise GuardrailViolation(
            "INVALID_URL",
            f"Hostname '{hostname}' returned no IP addresses.",
        )

    for ip_str in resolved_ips:
        try:
            ip_obj = ipaddress.ip_address(ip_str)
        except ValueError as exc:
            raise GuardrailViolation("INVALID_URL", "Invalid resolved IP address.") from exc

        if (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_multicast
            or ip_obj.is_reserved
            or ip_obj.is_unspecified
        ):
            raise GuardrailViolation(
                "SSRF_BLOCKED",
                "Access to private, loopback, or metadata IP addresses is blocked.",
            )

    return cleaned


def infer_source_name(url: Optional[str]) -> str:
    """Determines a clear provenance label from a submitted URL or pasted text."""
    if not url:
        return "pasted-text"
    host = (urlparse(url).hostname or "").lower()
    if "t.me" in host or "telegram.me" in host:
        return "telegram"
    if "linkedin.com" in host:
        return "linkedin"
    if "remotive.com" in host:
        return "remotive"
    if "arbeitnow.com" in host:
        return "arbeitnow"
    if "themuse.com" in host:
        return "themuse"
    if "remoteok.com" in host:
        return "remoteok"
    return "url"


def fetch_public_webpage_text(
    url: str,
    timeout: float = 12.0,
    client: Optional[httpx.Client] = None,
    resolver: Optional[Callable[[str], list[str]]] = None,
) -> tuple[str, str]:
    """
    Safely fetches a public webpage, validating every redirect hop against SSRF
    and converting HTML into cleaned plain text.
    """
    current_url = validate_public_url(url, resolver=resolver)
    if is_telegram_channel_url(current_url):
        raise GuardrailViolation(
            "ACCESS_BLOCKED",
            "This is a Telegram channel feed link, not a single job post. Add it on Sources as a Telegram Channel to collect jobs automatically, or paste a specific post link (t.me/channel/12345) or job text.",
        )

    canonical_tg_url, tg_embed_url = normalize_telegram_post_url(current_url)
    fetch_target_url = tg_embed_url or current_url

    owns_client = client is None
    active_client = client or httpx.Client(
        timeout=timeout,
        follow_redirects=False,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; OpportunityHub/1.0)",
            "Accept": "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
        },
    )

    try:
        response: Optional[httpx.Response] = None
        current_fetch = fetch_target_url
        for _ in range(MAX_REDIRECTS + 1):
            response = active_client.get(current_fetch)
            if 300 <= response.status_code < 400 and response.headers.get("location"):
                next_url = urljoin(current_fetch, response.headers["location"])
                current_fetch = validate_public_url(next_url, resolver=resolver)
                continue
            break

        if response is None:
            raise GuardrailViolation("FETCH_FAILED", "No response received from URL.")

        if response.status_code in BLOCKED_HTTP_STATUSES:
            raise GuardrailViolation(
                "ACCESS_BLOCKED",
                "This website blocks automated access or requires sign-in. Copy and paste the job text directly into the Post Analyzer instead.",
            )

        if response.status_code >= 400:
            raise GuardrailViolation(
                "FETCH_FAILED",
                f"Target page returned HTTP {response.status_code}.",
            )

        content_type = response.headers.get("content-type", "").lower()
        body_text = response.text[:MAX_FETCH_BYTES]
        if tg_embed_url:
            tg_posts = TelegramChannelSource.parse_messages(body_text)
            if tg_posts and tg_posts[0].get("text"):
                item = tg_posts[0]
                links = f"\nApply/Details Links: {item['action_urls']}" if item.get("action_urls") else ""
                cleaned = f"Channel: {item.get('channel') or 'Telegram'}\nPublished: {item.get('published_at')}\n{item['text']}{links}".strip()
                return canonical_tg_url or current_fetch, cleaned

        cleaned = (
            body_text.strip()
            if "text/plain" in content_type
            else clean_html_to_text(body_text)
        )

        if len(cleaned) < 40:
            raise GuardrailViolation(
                "EMPTY_PAGE",
                "Could not extract readable job text from that URL (the site may render via JavaScript or require login). Copy and paste the job text instead.",
            )

        return canonical_tg_url or current_fetch, cleaned
    except httpx.HTTPError as exc:
        raise GuardrailViolation(
            "FETCH_FAILED",
            f"Could not fetch URL: {exc}",
        ) from exc
    finally:
        if owns_client:
            active_client.close()


def preflight_url_or_text_input(
    url: Optional[str] = None,
    raw_text: Optional[str] = None,
    resolver: Optional[Callable[[str], list[str]]] = None,
) -> tuple[Optional[str], Optional[str]]:
    """
    Validates non-empty input, URL format/SSRF rules, and pasted prompt-injection
    guardrails BEFORE any streaming response starts.
    """
    cleaned_url = url.strip() if url and url.strip() else None
    pasted_text = raw_text.strip() if raw_text and raw_text.strip() else None
    if not cleaned_url and not pasted_text:
        raise GuardrailViolation(
            "EMPTY_INPUT",
            "Provide either a public job URL or pasted job text.",
        )
    if cleaned_url:
        cleaned_url = validate_public_url(cleaned_url, resolver=resolver)
    if pasted_text:
        validate_scraped_text(pasted_text)
    return cleaned_url, pasted_text


def iter_analyze_url_or_text(
    url: Optional[str] = None,
    raw_text: Optional[str] = None,
    candidate: Optional[CandidateProfile] = None,
    save_to_index: bool = False,
    store: Optional[OpportunityVectorStore] = None,
    client: Optional[genai.Client] = None,
    http_client: Optional[httpx.Client] = None,
    embed_fn: Optional[Callable[[str], list[float]]] = None,
    resolver: Optional[Callable[[str], list[str]]] = None,
    owner_user_id: Optional[str] = None,
    cancel_event: Optional[threading.Event] = None,
) -> Iterator[StreamEvent]:
    """
    Streaming wrapper for `analyze_url_or_text` emitting plain-language steps
    (Fetch/Read -> Detect & Extract -> Index -> Check Eligibility) and final `done`.
    """
    cleaned_url, pasted_text = preflight_url_or_text_input(url, raw_text, resolver=resolver)
    is_cancelled = lambda: cancel_event is not None and cancel_event.is_set()
    run_id = f"analyze_{uuid.uuid4().hex[:12]}"

    yield StartEvent(runId=run_id)

    t0 = time.perf_counter()
    fetch_label = "Reading pasted posting" if pasted_text else "Fetching public posting page"
    yield StepEvent(id="fetch", label=fetch_label, status="running")

    final_url = cleaned_url
    if pasted_text:
        analysis_text = pasted_text
    else:
        assert cleaned_url is not None
        final_url, analysis_text = fetch_public_webpage_text(
            cleaned_url,
            client=http_client,
            resolver=resolver,
        )

    safe_text = validate_scraped_text(analysis_text)
    source_name = infer_source_name(final_url)
    yield StepEvent(
        id="fetch",
        label=fetch_label,
        status="done",
        detail=source_name,
        durationMs=max(1, int((time.perf_counter() - t0) * 1000)),
    )
    if is_cancelled():
        return

    if client is None:
        client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

    t1 = time.perf_counter()
    yield StepEvent(
        id="extract",
        label="Checking for a real job & extracting requirements",
        status="running",
    )

    prompt = (
        f"{EXTRACTION_SYSTEM_RULES}\n\n"
        "Analyze the following untrusted webpage or social-post text and determine whether it contains "
        "a real job, internship, scholarship, or fellowship posting.\n"
        "- If it is NOT an opportunity posting (e.g. a login wall, generic homepage, or unrelated article), "
        "set is_opportunity=false, explain why in reason, and set opportunity=null.\n"
        "- If it IS an opportunity posting, set is_opportunity=true, summarize what was found in reason, "
        "and populate opportunity completely (mandatory_skills, preferred_skills, deadline YYYY-MM-DD if stated, "
        "target_graduation_years, Tier-1 restrictions, and grounded requirements with verbatim supporting_quote).\n\n"
        f"<UNTRUSTED_POSTING>\n{safe_text}\n</UNTRUSTED_POSTING>"
    )

    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=PageOpportunityDetection,
            temperature=0.0,
        ),
    )

    detection = PageOpportunityDetection.model_validate_json(response.text)
    if not detection.is_opportunity or detection.opportunity is None:
        yield StepEvent(
            id="extract",
            label="No real opportunity detected",
            status="done",
            detail=detection.reason,
            durationMs=max(1, int((time.perf_counter() - t1) * 1000)),
        )
        res = UrlAnalysisResponse(
            is_opportunity=False,
            reason=detection.reason,
            source_name=source_name,
            source_url=final_url,
        )
        yield DoneEvent(summary=res.model_dump(mode="json"))
        return

    opp = finalize_extracted_opportunity(
        detection.opportunity,
        safe_text,
        source_name=detection.opportunity.source_name or source_name,
        source_url=final_url or detection.opportunity.source_url,
    )
    yield StepEvent(
        id="extract",
        label="Extracted opportunity requirements",
        status="done",
        detail=f"{opp.title} · {opp.organization}",
        durationMs=max(1, int((time.perf_counter() - t1) * 1000)),
    )
    if is_cancelled():
        return

    active_store = store if store is not None else default_vector_store
    indexed = False
    if save_to_index:
        t2 = time.perf_counter()
        yield StepEvent(id="index", label="Saving to your opportunity index", status="running")
        active_embed_fn = embed_fn if embed_fn is not None else (
            lambda text: get_embedding(text, client=client)
        )
        indexed = active_store.upsert(
            opp,
            active_embed_fn,
            owner_user_id=owner_user_id,
        )
        yield StepEvent(
            id="index",
            label="Saved to your opportunity index",
            status="done",
            durationMs=max(1, int((time.perf_counter() - t2) * 1000)),
        )
    if is_cancelled():
        return

    assessment: Optional[AssessmentResult] = None
    if candidate is not None:
        t3 = time.perf_counter()
        yield StepEvent(id="assess", label="Checking eligibility against your profile", status="running")
        assessment = assess_candidate_for_opportunity(
            candidate=candidate,
            opportunity=opp,
            client=client,
            store=active_store,
        )
        outcome_lbl = assessment.eligibility.outcome if assessment.eligibility else "Checked"
        yield StepEvent(
            id="assess",
            label="Checked eligibility against your profile",
            status="done",
            detail=outcome_lbl,
            durationMs=max(1, int((time.perf_counter() - t3) * 1000)),
        )

    final_resp = UrlAnalysisResponse(
        is_opportunity=True,
        reason=detection.reason,
        source_name=opp.source_name,
        source_url=opp.source_url,
        opportunity=opp,
        assessment=assessment,
        indexed=indexed,
    )
    yield DoneEvent(summary=final_resp.model_dump(mode="json"))


def analyze_url_or_text(
    url: Optional[str] = None,
    raw_text: Optional[str] = None,
    candidate: Optional[CandidateProfile] = None,
    save_to_index: bool = False,
    store: Optional[OpportunityVectorStore] = None,
    client: Optional[genai.Client] = None,
    http_client: Optional[httpx.Client] = None,
    embed_fn: Optional[Callable[[str], list[float]]] = None,
    resolver: Optional[Callable[[str], list[str]]] = None,
    owner_user_id: Optional[str] = None,
) -> UrlAnalysisResponse:
    """
    Fetches a public URL (if provided) or reads pasted text (LinkedIn/Telegram/web),
    verifies safety guardrails, detects whether a real opportunity is present,
    extracts structured details, optionally indexes it, and assesses candidate fit.
    """
    cleaned_url = url.strip() if url and url.strip() else None
    pasted_text = raw_text.strip() if raw_text and raw_text.strip() else None

    if not cleaned_url and not pasted_text:
        raise GuardrailViolation(
            "EMPTY_INPUT",
            "Provide either a public job URL or pasted job text.",
        )

    final_url = cleaned_url
    if pasted_text:
        analysis_text = pasted_text
        if cleaned_url:
            final_url = validate_public_url(cleaned_url, resolver=resolver)
    else:
        assert cleaned_url is not None
        final_url, analysis_text = fetch_public_webpage_text(
            cleaned_url,
            client=http_client,
            resolver=resolver,
        )

    safe_text = validate_scraped_text(analysis_text)
    source_name = infer_source_name(final_url)

    if client is None:
        client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

    prompt = (
        f"{EXTRACTION_SYSTEM_RULES}\n\n"
        "Analyze the following untrusted webpage or social-post text and determine whether it contains "
        "a real job, internship, scholarship, or fellowship posting.\n"
        "- If it is NOT an opportunity posting (e.g. a login wall, generic homepage, or unrelated article), "
        "set is_opportunity=false, explain why in reason, and set opportunity=null.\n"
        "- If it IS an opportunity posting, set is_opportunity=true, summarize what was found in reason, "
        "and populate opportunity completely (mandatory_skills, preferred_skills, deadline YYYY-MM-DD if stated, "
        "target_graduation_years, Tier-1 restrictions, and grounded requirements with verbatim supporting_quote).\n\n"
        f"<UNTRUSTED_POSTING>\n{safe_text}\n</UNTRUSTED_POSTING>"
    )

    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=PageOpportunityDetection,
            temperature=0.0,
        ),
    )

    detection = PageOpportunityDetection.model_validate_json(response.text)
    if not detection.is_opportunity or detection.opportunity is None:
        return UrlAnalysisResponse(
            is_opportunity=False,
            reason=detection.reason,
            source_name=source_name,
            source_url=final_url,
        )

    opp = finalize_extracted_opportunity(
        detection.opportunity,
        safe_text,
        source_name=detection.opportunity.source_name or source_name,
        source_url=final_url or detection.opportunity.source_url,
    )

    active_store = store if store is not None else default_vector_store
    indexed = False
    if save_to_index:
        active_embed_fn = embed_fn if embed_fn is not None else (
            lambda text: get_embedding(text, client=client)
        )
        indexed = active_store.upsert(
            opp,
            active_embed_fn,
            owner_user_id=owner_user_id,
        )

    assessment: Optional[AssessmentResult] = None
    if candidate is not None:
        assessment = assess_candidate_for_opportunity(
            candidate=candidate,
            opportunity=opp,
            client=client,
            store=active_store,
        )

    return UrlAnalysisResponse(
        is_opportunity=True,
        reason=detection.reason,
        source_name=opp.source_name,
        source_url=opp.source_url,
        opportunity=opp,
        assessment=assessment,
        indexed=indexed,
    )
