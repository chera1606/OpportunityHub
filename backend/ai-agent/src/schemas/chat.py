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


class ChatResponse(BaseModel):
    """Structured response returned after processing one conversational turn."""
    session_id: str = Field(description="Active conversation session identifier")
    reply: str = Field(description="Agent's grounded response for this turn")
    turn_number: int = Field(description="1-based count of completed turns in this session")
    history_length: int = Field(description="Number of messages currently retained in memory")
    trace: AgentExecutionTrace = Field(description="Tool execution trace for this turn")