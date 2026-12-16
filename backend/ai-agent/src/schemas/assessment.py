from typing import Literal, Optional
from pydantic import BaseModel, Field

from src.schemas.trace import AgentExecutionTrace

EligibilityOutcome = Literal[
    "ELIGIBLE",
    "POTENTIALLY_ELIGIBLE",
    "NOT_ELIGIBLE",
    "NEEDS_REVIEW",
]
CriterionStatus = Literal[
    "MATCHED",
    "MISSING",
    "UNVERIFIED",
    "NEEDS_CONFIRMATION",
    "CONFLICT",
    "NOT_APPLICABLE",
]
AssessmentCompleteness = Literal[
    "complete_structured",
    "partial_extraction",
    "legacy_minimal",
]
ProfileFieldState = Literal[
    "verified",
    "user_confirmed",
    "document_extracted",
    "user_provided",
    "missing",
    "outdated",
]


class CriterionCheck(BaseModel):
    """Single evaluated requirement criterion with provenance and profile freshness."""

    requirement_id: str = Field(default="")
    tier: Literal["tier1_hard", "tier2_required", "tier3_preferred"]
    category: str
    requirement_text: str
    importance: Literal["mandatory", "preferred", "uncertain"]
    status: CriterionStatus
    supporting_quote: str = Field(default="")
    profile_field: Optional[str] = Field(default=None)
    profile_state: ProfileFieldState = Field(default="missing")
    reason: str
    confidence: Literal["high", "medium", "low"] = Field(default="medium")
    source_location: Optional[str] = Field(default=None)


class FitWeights(BaseModel):
    """Configurable deterministic weights for computing explainable Opportunity Fit."""

    mandatory_skills: float = 0.45
    preferred_skills: float = 0.20
    semantic_similarity: float = 0.25
    role_alignment: float = 0.10


class FitComponentBreakdown(BaseModel):
    """Transparent decomposition of why a role received its Fit index."""

    mandatory_skill_coverage: float = Field(ge=0.0, le=1.0)
    preferred_skill_coverage: float = Field(ge=0.0, le=1.0)
    semantic_similarity: float = Field(ge=0.0, le=1.0)
    role_alignment: float = Field(ge=0.0, le=1.0)


class FitAssessment(BaseModel):
    """
    Explainable skill/interest alignment index (0.0 to 1.0).
    Explicitly independent from Eligibility and NEVER represents probability of getting hired.
    """

    score: float = Field(ge=0.0, le=1.0)
    label: Literal["High Alignment", "Moderate Alignment", "Low Alignment"]
    components: FitComponentBreakdown
    weights: FitWeights = Field(default_factory=FitWeights)
    explanation: str


class EligibilityReport(BaseModel):
    """Auditable deterministic eligibility evaluation across Tiers 1, 2, and 3."""

    outcome: EligibilityOutcome
    assessment_completeness: AssessmentCompleteness
    schema_version: int = Field(default=1)
    engine_version: str = Field(default="eligibility-engine-v1.0")
    summary: str
    tier1_checks: list[CriterionCheck] = Field(default_factory=list)
    tier2_checks: list[CriterionCheck] = Field(default_factory=list)
    tier3_checks: list[CriterionCheck] = Field(default_factory=list)
    blocking_reasons: list[str] = Field(default_factory=list)
    confirmation_prompts: list[str] = Field(default_factory=list)
    conflict_warnings: list[str] = Field(default_factory=list)
    completeness_warnings: list[str] = Field(default_factory=list)
    audit_trail: list[str] = Field(default_factory=list)


class AssessmentResult(BaseModel):
    """The structured decision returned by the OpportunityHub assessment service."""

    candidate_name: str
    opportunity_title: str
    opportunity_id: Optional[str] = Field(default=None)
    external_id: Optional[str] = Field(default=None)
    is_eligible: bool = Field(
        description="True strictly when eligibility outcome is ELIGIBLE (all known mandatory criteria satisfied cleanly)"
    )
    deadline_status: str = Field(
        description="'ACTIVE', 'EXPIRED', 'NO_DEADLINE', 'INVALID', or 'UNKNOWN'"
    )
    days_remaining: Optional[int] = Field(default=None, description="Days left to apply if dated")
    matched_skills: list[str] = Field(default_factory=list)
    missing_skills: list[str] = Field(default_factory=list)
    verdict_summary: str = Field(description="Human-readable explanation grounded in evidence")
    eligibility: Optional[EligibilityReport] = Field(default=None)
    fit: Optional[FitAssessment] = Field(default=None)
    trace: AgentExecutionTrace = Field(description="Auditable flight recorder of the execution steps")
