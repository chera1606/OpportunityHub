from typing import Literal, Optional
from pydantic import BaseModel, Field

from src.schemas.profile import CandidateProfile

EmailReplyCategory = Literal[
    "confirmation",
    "assessment",
    "interview_invite",
    "document_request",
    "offer",
    "rejection",
    "other",
]
ScamRiskLevel = Literal["low", "medium", "high"]
ProposedOutcomeStage = Literal[
    "Applied",
    "Screening",
    "Interviewing",
    "Offer",
    "Rejected",
]


class SavedApplicationContext(BaseModel):
    """Lightweight summary of a student's saved application for matching replies."""

    id: str
    title: str
    organization: str
    status: str = "Submitted"
    outcome_stage: str = "Applied"


class EmailAnalyzeRequest(BaseModel):
    """Untrusted employer reply email submitted by the BFF for classification & action proposal."""

    sender: str = Field(default="", description="Email From address or display name")
    subject: str = Field(default="", description="Email subject line")
    raw_body: str = Field(description="Plain-text email body")
    received_at: Optional[str] = Field(default=None, description="ISO timestamp if known")
    candidate: Optional[CandidateProfile] = Field(default=None)
    saved_applications: list[SavedApplicationContext] = Field(default_factory=list)


class EmailAnalysisResult(BaseModel):
    """Structured classification, scam warning, and human-approval action proposal."""

    category: EmailReplyCategory
    organization: Optional[str] = Field(default=None)
    role_title: Optional[str] = Field(default=None)
    matched_application_id: Optional[str] = Field(
        default=None,
        description="ID from saved_applications if this email matches one, else None.",
    )
    match_confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    scam_risk: ScamRiskLevel = Field(default="low")
    scam_warnings: list[str] = Field(default_factory=list)
    proposed_outcome_stage: Optional[ProposedOutcomeStage] = Field(default=None)
    proposed_action_summary: str = Field(
        description="Short plain-language action proposed for student approval."
    )
    proposed_draft_subject: Optional[str] = Field(default=None)
    proposed_draft_body: Optional[str] = Field(default=None)
    proposed_event_title: Optional[str] = Field(default=None)
    proposed_event_date: Optional[str] = Field(default=None)
    gentle_message: Optional[str] = Field(
        default=None,
        description="Supportive message shown when category is rejection.",
    )
    summary: str = Field(description="1-2 sentence summary of the email.")
