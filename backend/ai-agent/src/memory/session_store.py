from typing import Optional
from pydantic import BaseModel, Field

from src.schemas.chat import ChatMessage, ChatRole, PipelineOpportunityContext
from src.schemas.profile import CandidateProfile


class SessionState(BaseModel):
    """In-memory state for a single student's multi-turn conversation."""
    session_id: str
    candidate: Optional[CandidateProfile] = None
    pipeline_context: list[PipelineOpportunityContext] = Field(default_factory=list)
    messages: list[ChatMessage] = Field(default_factory=list)
    total_turns: int = 0


class SessionStore:
    """
    Manages short-term conversational memory across HTTP requests using a
    fixed-size sliding window of complete (user, model) turns.
    """

    def __init__(self, max_turns: int = 5):
        if max_turns < 1:
            raise ValueError("max_turns must be at least 1")
        self.max_turns = max_turns
        self._sessions: dict[str, SessionState] = {}

    def get_or_create(self, session_id: str) -> SessionState:
        """Fetches an existing session or initializes a fresh one."""
        if session_id not in self._sessions:
            self._sessions[session_id] = SessionState(session_id=session_id)
        return self._sessions[session_id]

    def set_candidate(self, session_id: str, candidate: CandidateProfile) -> None:
        """Persists or updates the candidate profile associated with a session."""
        session = self.get_or_create(session_id)
        session.candidate = candidate

    def set_pipeline_context(
        self,
        session_id: str,
        pipeline_context: list[PipelineOpportunityContext],
    ) -> None:
        """Persists or refreshes the student's saved pipeline context for this session."""
        session = self.get_or_create(session_id)
        session.pipeline_context = list(pipeline_context)

    def append_turn(
        self,
        session_id: str,
        user_message: str,
        model_reply: str,
    ) -> SessionState:
        """
        Appends one complete (user, model) exchange and trims older turns
        if the sliding window capacity is exceeded.
        """
        session = self.get_or_create(session_id)
        session.messages.append(ChatMessage(role=ChatRole.USER, content=user_message))
        session.messages.append(ChatMessage(role=ChatRole.MODEL, content=model_reply))
        session.total_turns += 1

        max_messages = self.max_turns * 2
        if len(session.messages) > max_messages:
            session.messages = session.messages[-max_messages:]

        return session

    def get_history(self, session_id: str) -> list[ChatMessage]:
        """Returns a defensive copy of the session's active message window."""
        session = self.get_or_create(session_id)
        return list(session.messages)

    def clear_session(self, session_id: str) -> bool:
        """Removes a session from memory. Returns True if it existed."""
        return self._sessions.pop(session_id, None) is not None