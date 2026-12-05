import pytest
from unittest.mock import MagicMock
from fastapi.testclient import TestClient
from google.genai import types

from src.main import app
from src.memory.session_store import SessionStore
from src.schemas.chat import ChatRequest, ChatRole, PipelineOpportunityContext
from src.schemas.document import EducationRecord, ExperienceRecord, ProjectRecord
from src.schemas.profile import CandidateProfile, WorkAuthorizationRecord
from src.services.chat_service import handle_chat_turn


# ============================================================================
# 1. UNIT TESTS: SessionStore & Sliding Window Memory
# ============================================================================

def test_session_store_sliding_window_trims_oldest_turns():
    """Exceeding max_turns must drop the oldest complete (user, model) pair."""
    store = SessionStore(max_turns=2)

    store.append_turn("s1", "q1", "a1")
    store.append_turn("s1", "q2", "a2")
    state = store.append_turn("s1", "q3", "a3")

    assert state.total_turns == 3
    assert len(state.messages) == 4
    assert state.messages[0].role == ChatRole.USER
    assert state.messages[0].content == "q2"
    assert state.messages[-1].role == ChatRole.MODEL
    assert state.messages[-1].content == "a3"


def test_session_store_isolates_sessions():
    """Different session_ids must never share messages or candidate profiles."""
    store = SessionStore(max_turns=5)
    alice = CandidateProfile(name="Alice", graduation_year=2027, skills=["Python"])
    bob = CandidateProfile(name="Bob", graduation_year=2028, skills=["React"])

    store.set_candidate("s-alice", alice)
    store.set_candidate("s-bob", bob)
    store.append_turn("s-alice", "Hello from Alice", "Hi Alice")

    assert len(store.get_history("s-alice")) == 2
    assert len(store.get_history("s-bob")) == 0
    assert store.get_or_create("s-alice").candidate.name == "Alice"
    assert store.get_or_create("s-bob").candidate.name == "Bob"


def test_session_store_clear_session():
    """Clearing a session deletes its state and returns True only if it existed."""
    store = SessionStore(max_turns=5)
    store.append_turn("s1", "hi", "hello")

    assert store.clear_session("s1") is True
    assert store.clear_session("s1") is False
    assert len(store.get_history("s1")) == 0


def test_session_store_rejects_invalid_max_turns():
    """A sliding window smaller than 1 turn is invalid."""
    with pytest.raises(ValueError):
        SessionStore(max_turns=0)


# ============================================================================
# 2. UNIT TESTS: Multi-Turn Re-Hydration & Trace Slicing
# ============================================================================

def test_handle_chat_turn_rehydrates_history_and_persists_candidate():
    """
    Verifies Turn 1 saves candidate profile + reply, and Turn 2 re-hydrates
    Turn 1 history and remembers the candidate even when candidate=None.
    """
    store = SessionStore(max_turns=5)
    mock_client = MagicMock()

    # Fake Turn 1 SDK chat session (includes one tool call in this turn)
    turn1_chat = MagicMock()
    turn1_resp = MagicMock()
    turn1_resp.text = "You match DeepMind Research Scientist Fellowship."
    turn1_chat.send_message.return_value = turn1_resp
    turn1_chat.get_history.return_value = [
        types.Content(role="user", parts=[types.Part.from_text(text="Find AI jobs")]),
        types.Content(
            role="model",
            parts=[
                types.Part(
                    function_call=types.FunctionCall(
                        name="search_opportunities",
                        args={"query": "AI PyTorch", "top_k": 2},
                    )
                )
            ],
        ),
        types.Content(
            role="user",
            parts=[
                types.Part(
                    function_response=types.FunctionResponse(
                        name="search_opportunities",
                        response={"result": {"total_matches": 1}},
                    )
                )
            ],
        ),
        types.Content(
            role="model",
            parts=[types.Part.from_text(text=turn1_resp.text)],
        ),
    ]

    # Fake Turn 2 SDK chat session (pure follow-up, no tool call)
    turn2_chat = MagicMock()
    turn2_resp = MagicMock()
    turn2_resp.text = "DeepMind is on-site in London, UK."
    turn2_chat.send_message.return_value = turn2_resp
    turn2_chat.get_history.return_value = [
        types.Content(role="user", parts=[types.Part.from_text(text="Find AI jobs")]),
        types.Content(role="model", parts=[types.Part.from_text(text=turn1_resp.text)]),
        types.Content(role="user", parts=[types.Part.from_text(text="Is it remote?")]),
        types.Content(role="model", parts=[types.Part.from_text(text=turn2_resp.text)]),
    ]

    mock_client.chats.create.side_effect = [turn1_chat, turn2_chat]

    selam = CandidateProfile(
        name="Selam",
        graduation_year=2027,
        skills=["Python", "PyTorch"],
    )

    # Execute Turn 1 (with candidate profile)
    res1 = handle_chat_turn(
        ChatRequest(session_id="selam-1", message="Find AI jobs", candidate=selam),
        store=store,
        client=mock_client,
    )

    assert res1.turn_number == 1
    assert res1.history_length == 2
    assert len(res1.trace.steps) == 1
    assert res1.trace.steps[0].action == "search_opportunities"

    # Check Turn 1 call received empty history and Selam in system_instruction
    turn1_kwargs = mock_client.chats.create.call_args_list[0].kwargs
    assert turn1_kwargs["history"] == []
    assert "Selam" in turn1_kwargs["config"].system_instruction

    # Execute Turn 2 (WITHOUT candidate profile)
    res2 = handle_chat_turn(
        ChatRequest(session_id="selam-1", message="Is it remote?"),
        store=store,
        client=mock_client,
    )

    assert res2.turn_number == 2
    assert res2.history_length == 4
    assert len(res2.trace.steps) == 0
    assert "London" in res2.reply

    # Check Turn 2 call re-hydrated 2 prior messages AND preserved Selam in system_instruction
    turn2_kwargs = mock_client.chats.create.call_args_list[1].kwargs
    assert len(turn2_kwargs["history"]) == 2
    assert turn2_kwargs["history"][0].role == "user"
    assert turn2_kwargs["history"][1].role == "model"
    assert "Selam" in turn2_kwargs["config"].system_instruction


# ============================================================================
# 3. API ROUTE TEST: Session Reset Endpoint
# ============================================================================

def test_clear_chat_endpoint():
    """DELETE /api/v1/chat/{session_id} should return 200 with cleared status."""
    client = TestClient(app)
    response = client.delete("/api/v1/chat/nonexistent-session")
    assert response.status_code == 200
    assert response.json() == {"session_id": "nonexistent-session", "cleared": False}


def test_handle_chat_turn_injects_structured_evidence_and_pipeline_context_across_turns():
    """
    Verifies Turn 1 grounds Gemini's system_instruction with structured CV evidence
    (projects explicitly non-employment, work authorizations) + saved pipeline blockers,
    and Turn 2 retains that context even when omitted in the follow-up ChatRequest.
    """
    store = SessionStore(max_turns=5)
    mock_client = MagicMock()

    turn1_chat = MagicMock()
    turn1_resp = MagicMock()
    turn1_resp.text = "Your AgriPrice Tracker project supports Python/FastAPI, while EuroCloud is NOT_ELIGIBLE due to EU work authorization."
    turn1_chat.send_message.return_value = turn1_resp
    turn1_chat.get_history.return_value = [
        types.Content(role="user", parts=[types.Part.from_text(text="Review my pipeline blockers")]),
        types.Content(role="model", parts=[types.Part.from_text(text=turn1_resp.text)]),
    ]

    turn2_chat = MagicMock()
    turn2_resp = MagicMock()
    turn2_resp.text = "Your Chapa internship counts as formal experience (3 months)."
    turn2_chat.send_message.return_value = turn2_resp
    turn2_chat.get_history.return_value = [
        types.Content(role="user", parts=[types.Part.from_text(text="Review my pipeline blockers")]),
        types.Content(role="model", parts=[types.Part.from_text(text=turn1_resp.text)]),
        types.Content(role="user", parts=[types.Part.from_text(text="Does my internship count?")]),
        types.Content(role="model", parts=[types.Part.from_text(text=turn2_resp.text)]),
    ]

    mock_client.chats.create.side_effect = [turn1_chat, turn2_chat]

    candidate = CandidateProfile(
        name="Hana Tesfaye",
        location="Addis Ababa, Ethiopia",
        graduation_year=2027,
        skills=["Python", "FastAPI"],
        education_level="Undergraduate",
        target_role="Backend Engineer",
        experience_years=0.25,
        education_records=[
            EducationRecord(
                institution="Addis Ababa University",
                degree="B.Sc.",
                field_of_study="Computer Science",
                graduation_year=2027,
            )
        ],
        experience_records=[
            ExperienceRecord(
                role="Backend Intern",
                organization="Chapa",
                experience_type="internship",
                start_date="2025-06",
                end_date="2025-09",
                duration_months=3.0,
            )
        ],
        project_records=[
            ProjectRecord(
                name="AgriPrice Tracker",
                technologies=["FastAPI", "SQLite"],
            )
        ],
        certifications=["AWS Cloud Practitioner"],
        work_authorizations=[
            WorkAuthorizationRecord(
                region="ET",
                authorization_type="citizen_or_pr",
                requires_sponsorship=False,
            )
        ],
    )

    pipeline_ctx = [
        PipelineOpportunityContext(
            title="Cloud Backend Intern",
            organization="EuroCloud",
            status="Ready",
            deadline="2026-12-30",
            last_outcome="NOT_ELIGIBLE",
            fit_score=0.78,
            blocking_reasons=["Requires existing EU work authorization."],
            confirmation_prompts=["Confirm graduation year >= 2026."],
        )
    ]

    handle_chat_turn(
        ChatRequest(
            session_id="hana-1",
            message="Review my pipeline blockers",
            candidate=candidate,
            pipeline_context=pipeline_ctx,
        ),
        store=store,
        client=mock_client,
    )

    turn1_sys = mock_client.chats.create.call_args_list[0].kwargs["config"].system_instruction
    assert "CONFIRMED PROFILE & CV EVIDENCE:" in turn1_sys
    assert "Addis Ababa University" in turn1_sys
    assert "Backend Intern at Chapa" in turn1_sys
    assert "PROJECTS (Do NOT misrepresent as formal employment):" in turn1_sys
    assert "AgriPrice Tracker" in turn1_sys
    assert "DECLARED WORK AUTHORIZATIONS:" in turn1_sys
    assert "SAVED PIPELINE & LATEST ELIGIBILITY SNAPSHOTS:" in turn1_sys
    assert "Cloud Backend Intern @ EuroCloud" in turn1_sys
    assert "Requires existing EU work authorization." in turn1_sys

    handle_chat_turn(
        ChatRequest(session_id="hana-1", message="Does my internship count?"),
        store=store,
        client=mock_client,
    )

    turn2_sys = mock_client.chats.create.call_args_list[1].kwargs["config"].system_instruction
    assert "Cloud Backend Intern @ EuroCloud" in turn2_sys
    assert "Backend Intern at Chapa" in turn2_sys