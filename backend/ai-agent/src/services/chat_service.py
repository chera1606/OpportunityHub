import os
from pathlib import Path
from typing import Optional
from dotenv import load_dotenv
from google import genai
from google.genai import types

from src.guardrails.safety import build_tool_loop_config, validate_user_input
from src.memory.session_store import SessionStore
from src.schemas.chat import ChatMessage, ChatRequest, ChatResponse
from src.schemas.profile import CandidateProfile
from src.schemas.trace import AgentExecutionTrace, ReActStep
from src.tools.deadline_checker import verify_deadline
from src.tools.eligibility_checker import check_student_eligibility
from src.tools.opportunity_search import search_opportunities

_env_path = Path(__file__).resolve().parent.parent.parent / ".env"
if _env_path.exists():
    load_dotenv(dotenv_path=_env_path)
else:
    load_dotenv()

default_session_store = SessionStore(max_turns=5)


def _build_system_instruction(candidate: Optional[CandidateProfile]) -> str:
    """
    Constructs the system instruction, injecting the remembered CandidateProfile
    so core student facts survive sliding-window trimming.
    """
    base_instruction = (
        "You are the OpportunityHub Career Intelligence Agent. "
        "Help students discover opportunities, verify deadlines, and check eligibility "
        "across multi-turn conversations.\n\n"
        "Rules:\n"
        "1. Use `search_opportunities` when the student asks to discover or find roles.\n"
        "2. Whenever discussing or recommending specific opportunities from search results, "
        "ALWAYS call BOTH `verify_deadline` and `check_student_eligibility` before stating "
        "whether the candidate can apply, and explicitly warn if a deadline is EXPIRED.\n"
        "3. If the student asks a 'what if' question (e.g., adding a skill), re-run "
        "`check_student_eligibility` with the hypothetical skill list rather than guessing.\n"
        "4. Answer follow-up questions using prior conversation context when appropriate, "
        "and never invent opportunities, skills, or deadlines not observed in tool outputs."
    )

    if candidate is None:
        return (
            f"{base_instruction}\n\n"
            "Current Candidate Profile: Not provided yet. Ask for their graduation year "
            "and skills if needed to run eligibility checks."
        )

    skills_str = ", ".join(candidate.skills) if candidate.skills else "None listed"
    return (
        f"{base_instruction}\n\n"
        "Current Candidate Profile (Persisted in Session):\n"
        f"- Name: {candidate.name}\n"
        f"- Graduation Year: {candidate.graduation_year}\n"
        f"- Education Level: {candidate.education_level}\n"
        f"- Skills: {skills_str}"
    )


def _build_gemini_history(messages: list[ChatMessage]) -> list[types.Content]:
    """Converts stored ChatMessage objects into Gemini SDK Content objects."""
    return [
        types.Content(
            role=msg.role.value,
            parts=[types.Part.from_text(text=msg.content)],
        )
        for msg in messages
    ]


def _extract_turn_trace(
    turn_messages: list[types.Content],
    user_query: str,
    final_answer: str,
) -> AgentExecutionTrace:
    """Extracts only the tool calls and observations executed during this turn."""
    trace = AgentExecutionTrace(user_query=user_query, final_answer=final_answer)
    step_num = 1

    for message in turn_messages:
        for part in message.parts:
            if part.function_call:
                trace.steps.append(
                    ReActStep(
                        step_number=step_num,
                        action=part.function_call.name,
                        tool_input=dict(part.function_call.args),
                        observation={},
                    )
                )
                step_num += 1
            elif part.function_response:
                resp_name = part.function_response.name
                obs = dict(part.function_response.response)
                for step in trace.steps:
                    if step.action == resp_name and not step.observation:
                        step.observation = obs
                        break

    return trace


def handle_chat_turn(
    request: ChatRequest,
    store: Optional[SessionStore] = None,
    client: Optional[genai.Client] = None,
) -> ChatResponse:
    """
    Executes one conversational turn for a given session_id, validating input,
    re-hydrating prior memory, running the ReAct tool loop, and persisting the exchange.
    """
    cleaned_message = validate_user_input(request.message)

    active_store = store if store is not None else default_session_store
    if client is None:
        client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

    session = active_store.get_or_create(request.session_id)
    if request.candidate is not None:
        active_store.set_candidate(request.session_id, request.candidate)
        session = active_store.get_or_create(request.session_id)

    prior_messages = active_store.get_history(request.session_id)
    gemini_history = _build_gemini_history(prior_messages)

    tools = [search_opportunities, verify_deadline, check_student_eligibility]
    chat = client.chats.create(
        model="gemini-2.5-flash",
        history=gemini_history,
        config=types.GenerateContentConfig(
            tools=tools,
            temperature=0.0,
            automatic_function_calling=build_tool_loop_config(),
            system_instruction=_build_system_instruction(session.candidate),
        ),
    )

    response = chat.send_message(cleaned_message)
    reply_text = response.text or ""

    all_history = chat.get_history()
    new_turn_messages = all_history[len(gemini_history):]
    trace = _extract_turn_trace(
        turn_messages=new_turn_messages,
        user_query=cleaned_message,
        final_answer=reply_text,
    )

    updated_session = active_store.append_turn(
        session_id=request.session_id,
        user_message=cleaned_message,
        model_reply=reply_text,
    )

    return ChatResponse(
        session_id=request.session_id,
        reply=reply_text,
        turn_number=updated_session.total_turns,
        history_length=len(updated_session.messages),
        trace=trace,
    )