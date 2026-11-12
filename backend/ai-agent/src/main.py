from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

# Import our Pydantic Schemas
from src.schemas.profile import CandidateProfile
from src.schemas.opportunity import OpportunitySchema
from src.schemas.assessment import AssessmentResult

# Import our Services
from src.services.extractor import extract_opportunity_from_text
from src.services.assessment_service import assess_candidate_for_opportunity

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