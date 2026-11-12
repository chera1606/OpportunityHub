from pydantic import BaseModel, Field
from src.schemas.trace import AgentExecutionTrace

class AssessmentResult(BaseModel):
    """The structured decision returned by the OpportunityHub assessment service."""
    candidate_name: str
    opportunity_title: str
    is_eligible: bool = Field(description="True if student meets both deadline and all hard criteria")
    deadline_status: str = Field(description="'ACTIVE', 'EXPIRED', or 'UNKNOWN'")
    days_remaining: int = Field(description="Days left to apply")
    matched_skills: list[str] = Field(default_factory=list)
    missing_skills: list[str] = Field(default_factory=list)
    verdict_summary: str = Field(description="Human-readable explanation grounded in evidence")
    trace: AgentExecutionTrace = Field(description="Auditable flight recorder of the ReAct steps")