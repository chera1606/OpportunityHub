from typing import Optional
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from src.collectors.pipeline import CollectionReport, collect_opportunities_for_candidate
from src.collectors.sources import ArbeitnowSource, BaseOpportunitySource, RemotiveSource, RssFeedSource
from src.guardrails.safety import GuardrailViolation
from src.schemas.profile import CandidateProfile
from src.schemas.opportunity import OpportunitySchema
from src.schemas.assessment import AssessmentResult
from src.schemas.discovery import DiscoveryResult
from src.schemas.chat import ChatRequest, ChatResponse

from src.services.extractor import extract_opportunity_from_text
from src.services.assessment_service import assess_candidate_for_opportunity
from src.services.discovery_service import discover_and_assess_opportunities
from src.services.chat_service import handle_chat_turn, default_session_store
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


class IngestOpportunityRequest(BaseModel):
    opportunity: Optional[OpportunitySchema] = Field(
        default=None,
        description="Structured opportunity to index directly"
    )
    raw_text: Optional[str] = Field(
        default=None,
        description="Optional unstructured text to extract and index automatically"
    )


class IngestOpportunityResponse(BaseModel):
    indexed: bool = Field(description="True if newly embedded, False if unchanged duplicate skipped")
    total_indexed: int = Field(description="Total opportunities stored in the vector index")
    opportunity: OpportunitySchema


class CollectOpportunitiesRequest(BaseModel):
    candidate: CandidateProfile
    limit_per_source: int = Field(default=3, ge=1, le=10)
    rss_feeds: list[str] = Field(
        default_factory=list,
        description="Optional custom RSS 2.0 feed URLs to include in collection"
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
            opportunity=request.opportunity
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Assessment failed: {str(e)}")


@app.post("/api/v1/discover", response_model=DiscoveryResult)
def discover_opportunities(request: DiscoveryRequest):
    try:
        return discover_and_assess_opportunities(
            candidate=request.candidate,
            top_k=request.top_k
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
        indexed = default_vector_store.upsert(opp, get_embedding)
        return IngestOpportunityResponse(
            indexed=indexed,
            total_indexed=default_vector_store.count(),
            opportunity=opp
        )
    except GuardrailViolation as gv:
        raise HTTPException(status_code=400, detail={"rule": gv.rule, "message": str(gv)})
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {str(e)}")


@app.post("/api/v1/collect", response_model=CollectionReport)
def collect_opportunities(request: CollectOpportunitiesRequest):
    try:
        sources: list[BaseOpportunitySource] = [RemotiveSource(), ArbeitnowSource()]
        for url in request.rss_feeds:
            if url.strip():
                sources.append(RssFeedSource(feed_url=url.strip()))

        return collect_opportunities_for_candidate(
            candidate=request.candidate,
            sources=sources,
            limit_per_source=request.limit_per_source,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Collection failed: {str(e)}")


@app.get("/api/v1/opportunities")
def list_indexed_opportunities():
    items = default_vector_store.list_all()
    return {"total": len(items), "opportunities": items}