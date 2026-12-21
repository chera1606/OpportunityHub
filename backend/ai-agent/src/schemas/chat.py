from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field

from src.schemas.profile import CandidateProfile
from src.schemas.trace import AgentExecutionTrace


class ChatRole(str, Enum):
    """Valid speaker roles expected by the Gemini chat history API."""
    USER = "user"
    MODEL = "model"


class ChatMessage(BaseModel):
    """Represents a single conversational turn stored in session memory."""
    role: ChatRole = Field(description="Author of the message: 'user' or 'model'")
    content: str = Field(description="Plain text content of the message")


class PipelineOpportunityContext(BaseModel):
    """Saved pipeline opportunity and latest deterministic eligibility context for grounded chat."""
    title: str = Field(description="Opportunity title")
    organization: str = Field(description="Offering organization")
    status: str = Field(default="Discovered", description="Pipeline stage (Discovered/Ready/Submitted)")
    deadline: Optional[str] = Field(default=None, description="Deadline YYYY-MM-DD if known")
    last_outcome: Optional[str] = Field(
        default=None,
        description="Latest eligibility outcome (ELIGIBLE, POTENTIALLY_ELIGIBLE, NEEDS_REVIEW, NOT_ELIGIBLE)",
    )
    fit_score: Optional[float] = Field(default=None, description="Saved Fit index (0.0 to 1.0)")
    blocking_reasons: list[str] = Field(default_factory=list)
    confirmation_prompts: list[str] = Field(default_factory=list)
    conflict_warnings: list[str] = Field(default_factory=list)


class ChatRequest(BaseModel):
    """Incoming payload for a multi-turn conversation request."""
    session_id: str = Field(
        min_length=1,
        description="Unique identifier linking turns to the same conversation session"
    )
    message: str = Field(
        min_length=1,
        description="The student's current message or follow-up question"
    )
    candidate: Optional[CandidateProfile] = Field(
        default=None,
        description="Candidate profile; stored in session on first turn if provided"
    )
    pipeline_context: Optional[list[PipelineOpportunityContext]] = Field(
        default=None,
        description="Optional saved pipeline items + eligibility snapshots for advisor context"
    )
    user_id: Optional[str] = Field(
        default=None,
        description="Authenticated user ID for tenant-scoped opportunity search"
    )


class ChatResponse(BaseModel):
    """Structured response returned after processing one conversational turn."""
    session_id: str = Field(description="Active conversation session identifier")
    reply: str = Field(description="Agent's grounded response for this turn")
    turn_number: int = Field(description="1-based count of completed turns in this session")
    history_length: int = Field(description="Number of messages currently retained in memory")
    trace: AgentExecutionTrace = Field(description="Tool execution trace for this turn")