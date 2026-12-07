from typing import Optional
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from src.collectors.pipeline import CollectionReport, collect_opportunities_for_candidate
from src.collectors.sources import (
    ArbeitnowSource,
    BUILTIN_SOURCE_CATALOG,
    BaseOpportunitySource,
    RemoteOkSource,
    RemotiveSource,
    RssFeedSource,
    TelegramChannelSource,
    TheMuseSource,
    is_telegram_channel_url,
)
from src.guardrails.safety import GuardrailViolation
from src.schemas.profile import CandidateProfile
from src.schemas.document import DocumentKind, ExtractedDocumentProfile
from src.schemas.opportunity import OpportunitySchema
from src.schemas.assessment import AssessmentResult
from src.schemas.discovery import DiscoveryResult
from src.schemas.chat import ChatRequest, ChatResponse

from src.services.document_parser import extract_profile_from_document
from src.services.extractor import extract_opportunity_from_text
from src.services.assessment_service import assess_candidate_for_opportunity
from src.services.discovery_service import discover_and_assess_opportunities
from src.services.chat_service import handle_chat_turn, default_session_store
from src.services.prep_service import (
    ApplicationPrepPack,
    PrepareApplicationRequest,
    prepare_application_pack,
)
from src.services.url_analyzer import UrlAnalysisResponse, analyze_url_or_text
from src.tools.opportunity_search import default_vector_store, get_embedding

app = FastAPI(
    title="OpportunityHub AI Agent Service",
    description="Internal agentic microservice for opportunity extraction and candidate assessment.",
    version="1.0.0"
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
        description="Built-in source keys to query (remotive, arbeitnow, themuse, remoteok). None uses all."
    )
    rss_feeds: list[str] = Field(
        default_factory=list,
        description="Optional custom RSS 2.0 or Atom feed URLs to include in collection"
    )
    telegram_channels: list[str] = Field(
        default_factory=list,
        description="Optional public Telegram channel URLs (t.me/<channel> or t.me/s/<channel>)"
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


@app.post("/api/v1/extract", response_model=OpportunitySchema)
def extract_opportunity(request: ExtractionRequest):
    try:
        return extract_opportunity_from_text(request.raw_text)
    except GuardrailViolation as gv:
        raise HTTPException(status_code=400, detail={"rule": gv.rule, "message": str(gv)})
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Extraction failed: {str(e)}")


@app.post("/api/v1/assess", response_model=AssessmentResult)
def assess_candidate(request: AssessmentRequest):
    try:
        return assess_candidate_for_opportunity(
            candidate=request.candidate,
            opportunity=request.opportunity,
            store=default_vector_store,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Assessment failed: {str(e)}")


@app.post("/api/v1/discover", response_model=DiscoveryResult)
def discover_opportunities(request: DiscoveryRequest):
    try:
        return discover_and_assess_opportunities(
            candidate=request.candidate,
            top_k=request.top_k,
            store=default_vector_store,
            user_id=request.user_id,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Discovery failed: {str(e)}")


@app.post("/api/v1/chat", response_model=ChatResponse)
def chat_with_agent(request: ChatRequest):
    try:
        return handle_chat_turn(request)
    except GuardrailViolation as gv:
        raise HTTPException(status_code=400, detail={"rule": gv.rule, "message": str(gv)})
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Chat turn failed: {str(e)}")


@app.delete("/api/v1/chat/{session_id}")
def clear_chat_session(session_id: str):
    cleared = default_session_store.clear_session(session_id)
    return {"session_id": session_id, "cleared": cleared}


@app.post("/api/v1/opportunities/ingest", response_model=IngestOpportunityResponse)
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
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {str(e)}")


@app.get("/api/v1/sources")
def list_builtin_sources():
    return {"sources": BUILTIN_SOURCE_CATALOG}


@app.post("/api/v1/analyze", response_model=UrlAnalysisResponse)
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
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")


@app.post("/api/v1/collect", response_model=CollectionReport)
def collect_opportunities(request: CollectOpportunitiesRequest):
    try:
        builtin_registry: dict[str, type[BaseOpportunitySource]] = {
            "remotive": RemotiveSource,
            "arbeitnow": ArbeitnowSource,
            "themuse": TheMuseSource,
            "remoteok": RemoteOkSource,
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

        return collect_opportunities_for_candidate(
            candidate=request.candidate,
            sources=sources,
            limit_per_source=request.limit_per_source,
            owner_user_id=request.user_id,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Collection failed: {str(e)}")


@app.get("/api/v1/opportunities")
def list_indexed_opportunities(user_id: Optional[str] = None):
    items = [
        opp
        for opp in default_vector_store.list_all(user_id=user_id)
        if (opp.source_name or "").strip().lower() != "catalog"
    ]
    return {"total": len(items), "opportunities": items}


@app.post("/api/v1/prepare", response_model=ApplicationPrepPack)
def prepare_application(request: PrepareApplicationRequest):
    try:
        return prepare_application_pack(request)
    except GuardrailViolation as gv:
        raise HTTPException(
            status_code=400, detail={"rule": gv.rule, "message": str(gv)}
        )
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Application preparation failed: {str(e)}"
        )


@app.post("/api/v1/documents/extract", response_model=ExtractedDocumentProfile)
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
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Document extraction failed: {str(e)}"
        )