import logging
import os
import time
from typing import Any, Optional
import uuid
from fastapi import APIRouter, Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from src.collectors.pipeline import (
    CollectionReport,
    collect_opportunities_for_candidate,
    iter_collect_opportunities_for_candidate,
)
from src.collectors.sources import (
    ArbeitnowSource,
    BUILTIN_SOURCE_CATALOG,
    BaseOpportunitySource,
    HackerNewsJobsSource,
    HimalayasSource,
    JobicySource,
    RemoteOkSource,
    RemotiveSource,
    RssFeedSource,
    TelegramChannelSource,
    TheMuseSource,
    WeWorkRemotelySource,
    WebpageSource,
    WorkingNomadsSource,
    is_telegram_channel_url,
)
from src.guardrails.safety import GuardrailViolation, validate_user_input
from src.schemas.profile import CandidateProfile
from src.schemas.profile_links import (
    ProfileLinksAnalysisResult,
    ProfileLinksAnalyzeRequest,
)
from src.schemas.document import DocumentKind, ExtractedDocumentProfile
from src.schemas.email import EmailAnalysisResult, EmailAnalyzeRequest
from src.schemas.opportunity import OpportunitySchema
from src.schemas.assessment import AssessmentResult
from src.schemas.discovery import DiscoveryResult
from src.schemas.chat import ChatRequest, ChatResponse

from src.services.document_parser import (
    extract_profile_from_document,
    iter_extract_profile_from_document,
    preflight_document_extraction,
)
from src.services.email_reply_analyzer import analyze_employer_email
from src.services.extractor import extract_opportunity_from_text
from src.services.gemini_client import GeminiUnavailableError
from src.services.assessment_service import assess_candidate_for_opportunity
from src.services.discovery_service import (
    discover_and_assess_opportunities,
    iter_discover_and_assess_opportunities,
)
from src.services.chat_service import (
    default_session_store,
    handle_chat_turn,
    stream_chat_events,
)
from src.services.prep_service import (
    ApplicationPrepPack,
    PrepareApplicationRequest,
    iter_prepare_application_pack,
    prepare_application_pack,
)
from src.services.profile_link_analyzer import analyze_github_and_linkedin
from src.services.stream_runner import create_sse_response
from src.services.url_analyzer import (
    UrlAnalysisResponse,
    analyze_url_or_text,
    iter_analyze_url_or_text,
    preflight_url_or_text_input,
)
from src.tools.opportunity_search import default_vector_store, get_embedding
from src.observability.logging_config import configure_logging, request_id_var
from src.security.service_auth import _is_production_env, verify_internal_service_token

configure_logging()
logger = logging.getLogger("opportunityhub.api")


def build_fastapi_kwargs(is_prod: Optional[bool] = None) -> dict[str, Any]:
    """Disables interactive OpenAPI/Swagger endpoints in production."""
    prod = _is_production_env() if is_prod is None else is_prod
    return {
        "title": "OpportunityHub AI Agent Service",
        "description": "Internal agentic microservice for opportunity extraction and candidate assessment.",
        "version": "1.0.0",
        "docs_url": None if prod else "/docs",
        "redoc_url": None if prod else "/redoc",
        "openapi_url": None if prod else "/openapi.json",
    }


def _internal_error(operation: str, exc: Exception) -> HTTPException:
    """Logs full traceback with correlation ID and masks raw internals in production."""
    req_id = request_id_var.get()
    logger.exception("%s failed (request_id=%s)", operation, req_id, exc_info=exc)
    if _is_production_env():
        return HTTPException(
            status_code=500,
            detail={
                "rule": "INTERNAL_ERROR",
                "message": f"{operation} failed due to an internal error.",
                "request_id": req_id,
            },
        )
    return HTTPException(status_code=500, detail=f"{operation} failed: {str(exc)}")


def check_readiness() -> tuple[int, dict[str, Any]]:
    """Checks database connectivity and required production configuration."""
    db_ok = False
    try:
        db_ok = default_vector_store.ping()
    except Exception as exc:
        logger.warning("Readiness DB ping failed: %s", exc)
    gemini_ok = bool((os.getenv("GEMINI_API_KEY") or "").strip())
    is_prod = _is_production_env()
    ready = db_ok and (gemini_ok or not is_prod)
    payload = {
        "status": "ready" if ready else "not_ready",
        "database": "ok" if db_ok else "error",
        "gemini_configured": gemini_ok,
    }
    return (200 if ready else 503), payload


app = FastAPI(**build_fastapi_kwargs())


@app.middleware("http")
async def request_correlation_middleware(request: Request, call_next):
    req_id = (request.headers.get("x-request-id") or "").strip() or uuid.uuid4().hex[:12]
    token = request_id_var.set(req_id)
    started = time.perf_counter()
    try:
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - started) * 1000, 1)
        logger.info("%s %s -> %s (%.1fms)", request.method, request.url.path, response.status_code, duration_ms)
        response.headers["X-Request-ID"] = req_id
        return response
    finally:
        request_id_var.reset(token)


@app.exception_handler(GeminiUnavailableError)
async def gemini_unavailable_exception_handler(
    _request: Request,
    exc: GeminiUnavailableError,
) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        headers={"Retry-After": "5"},
        content={
            "detail": {
                "rule": "AI_SERVICE_UNAVAILABLE",
                "message": exc.message,
                "retryable": exc.retryable,
            }
        },
    )

api_router = APIRouter(
    prefix="/api/v1",
    dependencies=[Depends(verify_internal_service_token)],
)


class ExtractionRequest(BaseModel):
    raw_text: str = Field(description="Unstructured opportunity announcement text")


class AssessmentRequest(BaseModel):
    candidate: CandidateProfile
    opportunity: OpportunitySchema


class DiscoveryRequest(BaseModel):
    candidate: CandidateProfile
    top_k: int = Field(default=2, description="Number of top opportunities to discover and evaluate")
    user_id: Optional[str] = Field(
        default=None,
        description="Authenticated user ID for private pasted/custom-feed scoping"
    )


class IngestOpportunityRequest(BaseModel):
    opportunity: Optional[OpportunitySchema] = Field(
        default=None,
        description="Structured opportunity to index directly"
    )
    raw_text: Optional[str] = Field(
        default=None,
        description="Optional unstructured text to extract and index automatically"
    )
    user_id: Optional[str] = Field(
        default=None,
        description="Optional owner user ID for private postings"
    )


class IngestOpportunityResponse(BaseModel):
    indexed: bool = Field(description="True if newly embedded, False if unchanged duplicate skipped")
    total_indexed: int = Field(description="Total opportunities stored in the vector index")
    opportunity: OpportunitySchema


class CollectOpportunitiesRequest(BaseModel):
    candidate: CandidateProfile
    limit_per_source: int = Field(default=3, ge=1, le=10)
    enabled_sources: Optional[list[str]] = Field(
        default=None,
        description="Built-in source keys to query (remotive, arbeitnow, themuse, remoteok, himalayas, jobicy, workingnomads, weworkremotely, hnjobs). None uses all."
    )
    rss_feeds: list[str] = Field(
        default_factory=list,
        description="Optional custom RSS 2.0 or Atom feed URLs to include in collection"
    )
    telegram_channels: list[str] = Field(
        default_factory=list,
        description="Optional public Telegram channel URLs (t.me/<channel> or t.me/s/<channel>)"
    )
    webpage_urls: list[str] = Field(
        default_factory=list,
        description="Optional custom webpage or JSON/RSS job-board URLs submitted by the user"
    )
    user_id: Optional[str] = Field(
        default=None,
        description="Authenticated user ID used to scope custom RSS/Telegram channel postings"
    )


class AnalyzeOpportunityRequest(BaseModel):
    url: Optional[str] = Field(
        default=None,
        description="Optional public job posting URL to fetch and analyze"
    )
    raw_text: Optional[str] = Field(
        default=None,
        description="Optional pasted posting text (LinkedIn, Telegram Afriwork, etc.)"
    )
    candidate: Optional[CandidateProfile] = Field(
        default=None,
        description="Optional candidate profile for deterministic eligibility assessment"
    )
    save_to_index: bool = Field(
        default=False,
        description="Set True to store extracted opportunity in the persistent vector index"
    )
    user_id: Optional[str] = Field(
        default=None,
        description="Authenticated user ID used to scope saved URL/pasted postings"
    )


@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "ai-agent"}


@app.get("/ready")
def readiness_check():
    status_code, payload = check_readiness()
    return JSONResponse(status_code=status_code, content=payload)


@api_router.post("/extract", response_model=OpportunitySchema)
def extract_opportunity(request: ExtractionRequest):
    try:
        return extract_opportunity_from_text(request.raw_text)
    except GuardrailViolation as gv:
        raise HTTPException(status_code=400, detail={"rule": gv.rule, "message": str(gv)})
    except GeminiUnavailableError:
        raise
    except Exception as e:
        raise _internal_error("Extraction", e)


@api_router.post("/assess", response_model=AssessmentResult)
def assess_candidate(request: AssessmentRequest):
    try:
        return assess_candidate_for_opportunity(
            candidate=request.candidate,
            opportunity=request.opportunity,
            store=default_vector_store,
        )
    except GeminiUnavailableError:
        raise
    except Exception as e:
        raise _internal_error("Assessment", e)


@api_router.post("/discover", response_model=DiscoveryResult)
def discover_opportunities(request: DiscoveryRequest):
    try:
        return discover_and_assess_opportunities(
            candidate=request.candidate,
            top_k=request.top_k,
            store=default_vector_store,
            user_id=request.user_id,
        )
    except GeminiUnavailableError:
        raise
    except Exception as e:
        raise _internal_error("Discovery", e)


@api_router.post("/discover/stream")
async def stream_discover_opportunities(
    request: Request,
    payload: DiscoveryRequest,
):
    return create_sse_response(
        request,
        lambda cancel_event: iter_discover_and_assess_opportunities(
            candidate=payload.candidate,
            top_k=payload.top_k,
            store=default_vector_store,
            user_id=payload.user_id,
            cancel_event=cancel_event,
        ),
    )


@api_router.post("/chat", response_model=ChatResponse)
def chat_with_agent(request: ChatRequest):
    try:
        return handle_chat_turn(request)
    except GuardrailViolation as gv:
        raise HTTPException(status_code=400, detail={"rule": gv.rule, "message": str(gv)})
    except GeminiUnavailableError:
        raise
    except Exception as e:
        raise _internal_error("Chat turn", e)


@api_router.post("/chat/stream")
async def stream_chat_with_agent(request: Request, payload: ChatRequest):
    # Enforce guardrails BEFORE returning StreamingResponse so violations return JSON 4xx
    try:
        validate_user_input(payload.message)
    except GuardrailViolation as gv:
        raise HTTPException(status_code=400, detail={"rule": gv.rule, "message": str(gv)})

    return create_sse_response(
        request,
        lambda cancel_event: stream_chat_events(
            payload,
            cancel_event=cancel_event,
        ),
    )


@api_router.delete("/chat/{session_id}")
def clear_chat_session(session_id: str):
    cleared = default_session_store.clear_session(session_id)
    return {"session_id": session_id, "cleared": cleared}


@api_router.post("/opportunities/ingest", response_model=IngestOpportunityResponse)
def ingest_opportunity(request: IngestOpportunityRequest):
    if request.opportunity is None and not (request.raw_text and request.raw_text.strip()):
        raise HTTPException(
            status_code=400,
            detail="Provide either 'opportunity' or non-empty 'raw_text'."
        )
    try:
        opp = (
            request.opportunity
            if request.opportunity is not None
            else extract_opportunity_from_text(request.raw_text)
        )
        indexed = default_vector_store.upsert(
            opp,
            get_embedding,
            owner_user_id=request.user_id,
        )
        return IngestOpportunityResponse(
            indexed=indexed,
            total_indexed=default_vector_store.count(user_id=request.user_id),
            opportunity=opp
        )
    except GuardrailViolation as gv:
        raise HTTPException(status_code=400, detail={"rule": gv.rule, "message": str(gv)})
    except GeminiUnavailableError:
        raise
    except Exception as e:
        raise _internal_error("Ingestion", e)


@api_router.get("/sources")
def list_builtin_sources():
    return {"sources": BUILTIN_SOURCE_CATALOG}


@api_router.post("/analyze", response_model=UrlAnalysisResponse)
def analyze_opportunity(request: AnalyzeOpportunityRequest):
    try:
        return analyze_url_or_text(
            url=request.url,
            raw_text=request.raw_text,
            candidate=request.candidate,
            save_to_index=request.save_to_index,
            owner_user_id=request.user_id,
        )
    except GuardrailViolation as gv:
        raise HTTPException(status_code=400, detail={"rule": gv.rule, "message": str(gv)})
    except GeminiUnavailableError:
        raise
    except Exception as e:
        raise _internal_error("Analysis", e)


@api_router.post("/analyze/stream")
async def stream_analyze_opportunity(
    request: Request,
    payload: AnalyzeOpportunityRequest,
):
    try:
        preflight_url_or_text_input(payload.url, payload.raw_text)
    except GuardrailViolation as gv:
        raise HTTPException(status_code=400, detail={"rule": gv.rule, "message": str(gv)})

    return create_sse_response(
        request,
        lambda cancel_event: iter_analyze_url_or_text(
            url=payload.url,
            raw_text=payload.raw_text,
            candidate=payload.candidate,
            save_to_index=payload.save_to_index,
            owner_user_id=payload.user_id,
            cancel_event=cancel_event,
        ),
    )


def _build_collection_sources(request: CollectOpportunitiesRequest) -> list[BaseOpportunitySource]:
    builtin_registry: dict[str, type[BaseOpportunitySource]] = {
        "remotive": RemotiveSource,
        "arbeitnow": ArbeitnowSource,
        "themuse": TheMuseSource,
        "remoteok": RemoteOkSource,
        "himalayas": HimalayasSource,
        "jobicy": JobicySource,
        "workingnomads": WorkingNomadsSource,
        "weworkremotely": WeWorkRemotelySource,
        "hnjobs": HackerNewsJobsSource,
    }
    selected_keys = (
        [key.strip().lower() for key in request.enabled_sources]
        if request.enabled_sources is not None
        else list(builtin_registry.keys())
    )
    sources: list[BaseOpportunitySource] = [
        builtin_registry[key]()
        for key in selected_keys
        if key in builtin_registry
    ]
    for url in request.rss_feeds:
        cleaned = url.strip()
        if not cleaned:
            continue
        if is_telegram_channel_url(cleaned):
            sources.append(TelegramChannelSource(channel_url=cleaned))
        else:
            sources.append(RssFeedSource(feed_url=cleaned))
    seen_tg = {u.strip().lower() for u in request.rss_feeds if u.strip()}
    for tg_url in request.telegram_channels:
        cleaned = tg_url.strip()
        if cleaned and cleaned.lower() not in seen_tg:
            seen_tg.add(cleaned.lower())
            sources.append(TelegramChannelSource(channel_url=cleaned))
    seen_web = set(seen_tg)
    for web_url in request.webpage_urls:
        cleaned = web_url.strip()
        if not cleaned or cleaned.lower() in seen_web:
            continue
        seen_web.add(cleaned.lower())
        if is_telegram_channel_url(cleaned):
            sources.append(TelegramChannelSource(channel_url=cleaned))
        else:
            sources.append(WebpageSource(page_url=cleaned))
    return sources


@api_router.post("/collect", response_model=CollectionReport)
def collect_opportunities(request: CollectOpportunitiesRequest):
    try:
        sources = _build_collection_sources(request)
        return collect_opportunities_for_candidate(
            candidate=request.candidate,
            sources=sources,
            limit_per_source=request.limit_per_source,
            owner_user_id=request.user_id,
        )
    except GeminiUnavailableError:
        raise
    except Exception as e:
        raise _internal_error("Collection", e)


@api_router.post("/collect/stream")
async def stream_collect_opportunities(
    request: Request,
    payload: CollectOpportunitiesRequest,
):
    sources = _build_collection_sources(payload)
    if not sources:
        raise HTTPException(
            status_code=400,
            detail="Enable at least one job source, Telegram channel, or RSS feed before collecting.",
        )

    return create_sse_response(
        request,
        lambda cancel_event: iter_collect_opportunities_for_candidate(
            candidate=payload.candidate,
            sources=sources,
            limit_per_source=payload.limit_per_source,
            owner_user_id=payload.user_id,
            cancel_event=cancel_event,
            emit_recommendations=True,
        ),
    )


@api_router.get("/opportunities")
def list_indexed_opportunities(
    user_id: Optional[str] = None,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    items = [
        opp
        for opp in default_vector_store.list_all(user_id=user_id)
        if (opp.source_name or "").strip().lower() != "catalog"
    ]
    total = len(items)
    sliced = items[offset : offset + limit]
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "opportunities": sliced,
    }


@api_router.delete("/opportunities/{opportunity_id}")
def delete_owned_opportunity(
    opportunity_id: str,
    user_id: str = Query(..., min_length=1),
):
    deleted = default_vector_store.delete_owned(opportunity_id, user_id)
    return {
        "deleted": deleted,
        "opportunity_id": opportunity_id,
    }


@api_router.post("/prepare", response_model=ApplicationPrepPack)
def prepare_application(request: PrepareApplicationRequest):
    try:
        return prepare_application_pack(request)
    except GuardrailViolation as gv:
        raise HTTPException(
            status_code=400, detail={"rule": gv.rule, "message": str(gv)}
        )
    except GeminiUnavailableError:
        raise
    except Exception as e:
        raise _internal_error("Application preparation", e)


@api_router.post("/prepare/stream")
async def stream_prepare_application(
    request: Request,
    payload: PrepareApplicationRequest,
):
    has_any_context = any(
        bool(v and str(v).strip())
        for v in (
            payload.source_url,
            payload.application_url,
            payload.description_summary,
            payload.form_text,
        )
    )
    if not has_any_context:
        raise HTTPException(
            status_code=400,
            detail={
                "rule": "EMPTY_INPUT",
                "message": "Add an application URL, description summary, or paste the form questions before running Application Prep.",
            },
        )

    return create_sse_response(
        request,
        lambda cancel_event: iter_prepare_application_pack(
            payload,
            cancel_event=cancel_event,
        ),
    )


@api_router.post("/documents/extract", response_model=ExtractedDocumentProfile)
def extract_document_profile(
    file: UploadFile = File(...),
    document_kind: DocumentKind = Form("cv"),
):
    raw_bytes = file.file.read()
    try:
        return extract_profile_from_document(
            raw_bytes=raw_bytes,
            filename=file.filename or "document.pdf",
            document_kind=document_kind,
        )
    except GuardrailViolation as gv:
        raise HTTPException(
            status_code=400, detail={"rule": gv.rule, "message": str(gv)}
        )
    except GeminiUnavailableError:
        raise
    except Exception as e:
        raise _internal_error("Document extraction", e)


@api_router.post("/documents/extract/stream")
async def stream_extract_document_profile(
    request: Request,
    file: UploadFile = File(...),
    document_kind: DocumentKind = Form("cv"),
):
    raw_bytes = file.file.read()
    filename = file.filename or "document.pdf"
    try:
        preflight_result = preflight_document_extraction(raw_bytes, filename=filename)
    except GuardrailViolation as gv:
        raise HTTPException(
            status_code=400, detail={"rule": gv.rule, "message": str(gv)}
        )

    return create_sse_response(
        request,
        lambda cancel_event: iter_extract_profile_from_document(
            raw_bytes=raw_bytes,
            filename=filename,
            document_kind=document_kind,
            cancel_event=cancel_event,
            preflight_result=preflight_result,
        ),
    )


@api_router.post("/emails/analyze", response_model=EmailAnalysisResult)
def analyze_email_reply(request: EmailAnalyzeRequest):
    try:
        return analyze_employer_email(request)
    except GuardrailViolation as gv:
        raise HTTPException(
            status_code=400, detail={"rule": gv.rule, "message": str(gv)}
        )
    except GeminiUnavailableError:
        raise
    except Exception as e:
        raise _internal_error("Email reply analysis", e)


@api_router.post("/profiles/analyze-links", response_model=ProfileLinksAnalysisResult)
def analyze_profile_links(request: ProfileLinksAnalyzeRequest):
    try:
        return analyze_github_and_linkedin(request)
    except GuardrailViolation as gv:
        raise HTTPException(
            status_code=400, detail={"rule": gv.rule, "message": str(gv)}
        )
    except GeminiUnavailableError:
        raise
    except Exception as e:
        raise _internal_error("Profile links analysis", e)


app.include_router(api_router)