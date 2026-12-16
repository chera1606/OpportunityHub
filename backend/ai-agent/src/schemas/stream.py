from typing import Annotated, Any, Literal, Optional, Union
from pydantic import BaseModel, Field

from src.schemas.discovery import OpportunityRecommendation
from src.schemas.trace import AgentExecutionTrace

SSE_HEARTBEAT = ": ping\n\n"

StreamStatus = Literal["running", "done", "error"]


class Citation(BaseModel):
    """Grounded citation linking a chat statement to an inspected opportunity or source."""

    title: str
    organization: Optional[str] = None
    opportunityId: Optional[str] = None
    sourceUrl: Optional[str] = None
    sourceName: Optional[str] = None
    snippet: Optional[str] = None


class StartEvent(BaseModel):
    type: Literal["start"] = "start"
    runId: str
    sessionId: Optional[str] = None


class StepEvent(BaseModel):
    type: Literal["step"] = "step"
    id: str
    label: str
    status: StreamStatus
    detail: Optional[str] = None
    durationMs: Optional[int] = None


class ToolEvent(BaseModel):
    type: Literal["tool"] = "tool"
    id: str
    name: str
    summary: str
    status: StreamStatus


class TokenEvent(BaseModel):
    type: Literal["token"] = "token"
    text: str


class ResultEvent(BaseModel):
    type: Literal["result"] = "result"
    kind: Literal["opportunity"] = "opportunity"
    data: OpportunityRecommendation


class SourceEvent(BaseModel):
    type: Literal["source"] = "source"
    name: str
    fetched: int
    error: Optional[str] = None


class ProgressEvent(BaseModel):
    type: Literal["progress"] = "progress"
    done: int
    total: int
    stage: str


class CitationsEvent(BaseModel):
    type: Literal["citations"] = "citations"
    items: list[Citation]


class SuggestionsEvent(BaseModel):
    type: Literal["suggestions"] = "suggestions"
    items: list[str]


class DoneEvent(BaseModel):
    type: Literal["done"] = "done"
    summary: Optional[dict[str, Any]] = None
    trace: Optional[AgentExecutionTrace] = None
    turnNumber: Optional[int] = None
    historyLength: Optional[int] = None


class ErrorEvent(BaseModel):
    type: Literal["error"] = "error"
    code: str
    message: str
    retryable: bool


StreamEvent = Annotated[
    Union[
        StartEvent,
        StepEvent,
        ToolEvent,
        TokenEvent,
        ResultEvent,
        SourceEvent,
        ProgressEvent,
        CitationsEvent,
        SuggestionsEvent,
        DoneEvent,
        ErrorEvent,
    ],
    Field(discriminator="type"),
]


def format_sse_event(event_id: int, event: BaseModel) -> str:
    """Serializes one StreamEvent into an SSE frame with an incrementing id."""
    payload = event.model_dump_json(exclude_none=True)
    return f"id: {event_id}\ndata: {payload}\n\n"
