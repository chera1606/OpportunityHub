from typing import Optional
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

# Import our Pydantic Schemas
from src.schemas.profile import CandidateProfile
from src.schemas.opportunity import OpportunitySchema
from src.schemas.assessment import AssessmentResult
from src.schemas.discovery import DiscoveryResult
from src.schemas.chat import ChatRequest, ChatResponse

# Import our Services & Vector Store
from src.services.extractor import extract_opportunity_from_text
from src.services.assessment_service import assess_candidate_for_opportunity
from src.services.discovery_service import discover_and_assess_opportunities
from src.services.chat_service import handle_chat_turn, default_session_store
from src.tools.opportunity_search import default_vector_store, get_embedding

# 1. Initialize FastAPI with metadata
app = FastAPI(
    title="OpportunityHub AI Agent Service",
    description="Internal agentic microservice for opportunity extraction and candidate assessment.",
    version="1.0.0"
)

# 2. Request schema for raw announcement extraction
class ExtractionRequest(BaseModel):
    raw_text: str = Field(description="Unstructured opportunity announcement text")

# 3. Request schema for candidate assessment
class AssessmentRequest(BaseModel):
    candidate: CandidateProfile
    opportunity: OpportunitySchema

# 4. Request schema for autonomous discovery
class DiscoveryRequest(BaseModel):
    candidate: CandidateProfile
    top_k: int = Field(default=2, description="Number of top opportunities to discover and evaluate")

# 5. Request/Response schemas for vector store ingestion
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

# -------------------------------------------------------------
# ENDPOINT 1: Health Check (Vital for Docker & Kubernetes)
# -------------------------------------------------------------
@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "ai-agent"}

# -------------------------------------------------------------
# ENDPOINT 2: Extract Opportunity from Raw Text
# -------------------------------------------------------------
@app.post("/api/v1/extract", response_model=OpportunitySchema)
def extract_opportunity(request: ExtractionRequest):
    try:
        opportunity = extract_opportunity_from_text(request.raw_text)
        return opportunity
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Extraction failed: {str(e)}")

# -------------------------------------------------------------
# ENDPOINT 3: Assess Candidate using ReAct Agent
# -------------------------------------------------------------
@app.post("/api/v1/assess", response_model=AssessmentResult)
def assess_candidate(request: AssessmentRequest):
    try:
        result = assess_candidate_for_opportunity(
            candidate=request.candidate,
            opportunity=request.opportunity
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Assessment failed: {str(e)}")

# -------------------------------------------------------------
# ENDPOINT 4: Autonomous Opportunity Discovery & Assessment
# -------------------------------------------------------------
@app.post("/api/v1/discover", response_model=DiscoveryResult)
def discover_opportunities(request: DiscoveryRequest):
    try:
        result = discover_and_assess_opportunities(
            candidate=request.candidate,
            top_k=request.top_k
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Discovery failed: {str(e)}")

# -------------------------------------------------------------
# ENDPOINT 5: Multi-Turn Conversational Agent
# -------------------------------------------------------------
@app.post("/api/v1/chat", response_model=ChatResponse)
def chat_with_agent(request: ChatRequest):
    try:
        return handle_chat_turn(request)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Chat turn failed: {str(e)}")

# -------------------------------------------------------------
# ENDPOINT 6: Clear Conversation Session Memory
# -------------------------------------------------------------
@app.delete("/api/v1/chat/{session_id}")
def clear_chat_session(session_id: str):
    cleared = default_session_store.clear_session(session_id)
    return {"session_id": session_id, "cleared": cleared}

# -------------------------------------------------------------
# ENDPOINT 7: Ingest Opportunity into Persistent Vector Store
# -------------------------------------------------------------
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
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {str(e)}")

# -------------------------------------------------------------
# ENDPOINT 8: List Indexed Opportunities
# -------------------------------------------------------------
@app.get("/api/v1/opportunities")
def list_indexed_opportunities():
    items = default_vector_store.list_all()
    return {"total": len(items), "opportunities": items}