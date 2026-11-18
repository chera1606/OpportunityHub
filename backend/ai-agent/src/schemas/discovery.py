from pydantic import BaseModel, Field
from typing import Optional
from src.schemas.trace import AgentExecutionTrace

class OpportunityRecommendation(BaseModel):
    title: str = Field(description="Job or fellowship title")
    organization: str = Field(description="Organization offering the opportunity")
    relevance_score: float = Field(description="Cosine similarity relevance score (0.0 to 1.0)")
    deadline: Optional[str] = Field(default=None, description="Deadline date string in YYYY-MM-DD")
    deadline_status: str = Field(default="UNKNOWN", description="'ACTIVE', 'EXPIRED', or 'UNKNOWN'")
    days_remaining: int = Field(default=0, description="Days remaining until application deadline")
    is_eligible: bool = Field(default=False, description="True if candidate meets all graduation and skill criteria")
    matched_skills: list[str] = Field(default_factory=list, description="Candidate skills that match requirements")
    missing_skills: list[str] = Field(default_factory=list, description="Mandatory skills the candidate lacks")
    reasoning: str = Field(description="Agent's synthesized explanation for why this opportunity fits or fails")

class DiscoveryResult(BaseModel):
    candidate_name: str = Field(description="Name of the evaluated candidate")
    recommendations: list[OpportunityRecommendation] = Field(default_factory=list, description="List of ranked and evaluated opportunities")
    summary: str = Field(description="Agent's high-level advisory summary to the candidate")
    trace: AgentExecutionTrace = Field(description="Auditable flight recorder of all tool actions and observations")