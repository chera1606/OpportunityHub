from pydantic import BaseModel, Field
from typing import Optional

from src.schemas.assessment import EligibilityReport, FitAssessment
from src.schemas.trace import AgentExecutionTrace


class OpportunityRecommendation(BaseModel):
    opportunity_id: Optional[str] = Field(default=None, description="Stable internal opportunity identifier")
    external_id: Optional[str] = Field(default=None, description="Provider-specific job ID")
    title: str = Field(description="Job or fellowship title")
    organization: str = Field(description="Organization offering the opportunity")
    opportunity_type: str = Field(default="internship", description="Type of opportunity")
    is_remote: bool = Field(default=False, description="True if remote work is allowed")
    location: str = Field(default="", description="City/Country or 'Remote'")
    mandatory_skills: list[str] = Field(
        default_factory=list, description="Mandatory skills required by this opportunity"
    )
    preferred_skills: list[str] = Field(
        default_factory=list, description="Preferred nice-to-have skills"
    )
    target_graduation_years: list[int] = Field(
        default_factory=list, description="Eligible graduation years if specified"
    )
    source_url: Optional[str] = Field(default=None, description="Direct URL to the original posting")
    source_name: Optional[str] = Field(default=None, description="Origin source name (e.g. 'remotive', 'url')")
    description_summary: Optional[str] = Field(default=None, description="Cleaned plain-text job summary")
    relevance_score: float = Field(
        description="Explainable Fit alignment index (0.0 to 1.0); NOT hiring probability"
    )
    deadline: Optional[str] = Field(default=None, description="Deadline date string in YYYY-MM-DD")
    deadline_status: str = Field(
        default="UNKNOWN",
        description="'ACTIVE', 'EXPIRED', 'NO_DEADLINE', 'INVALID', or 'UNKNOWN'",
    )
    days_remaining: Optional[int] = Field(default=None, description="Days remaining until deadline if dated")
    is_eligible: bool = Field(
        default=False,
        description="True strictly when deterministic EligibilityReport outcome == 'ELIGIBLE'",
    )
    matched_skills: list[str] = Field(default_factory=list, description="Mandatory candidate skills matched")
    missing_skills: list[str] = Field(default_factory=list, description="Mandatory skills the candidate lacks")
    reasoning: str = Field(description="Synthesized grounded explanation for eligibility and fit")
    eligibility: Optional[EligibilityReport] = Field(
        default=None,
        description="Structured 3-tier deterministic eligibility breakdown, outcome, and evidence",
    )
    fit: Optional[FitAssessment] = Field(
        default=None,
        description="Independent explainable skill/topic alignment breakdown",
    )


class DiscoveryResult(BaseModel):
    candidate_name: str = Field(description="Name of the evaluated candidate")
    recommendations: list[OpportunityRecommendation] = Field(
        default_factory=list, description="List of ranked and evaluated opportunities"
    )
    summary: str = Field(description="Advisory summary separating eligible, uncertain, and restricted items")
    trace: AgentExecutionTrace = Field(description="Auditable flight recorder of tool actions and engine steps")
