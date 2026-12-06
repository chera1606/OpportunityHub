import os
from pathlib import Path
from typing import Optional
from dotenv import load_dotenv
from google import genai
from google.genai import types

from src.guardrails.safety import build_tool_loop_config, validate_user_input
from src.memory.session_store import SessionStore
from src.schemas.chat import (
    ChatMessage,
    ChatRequest,
    ChatResponse,
    PipelineOpportunityContext,
)
from src.schemas.profile import CandidateProfile
from src.schemas.trace import AgentExecutionTrace, ReActStep
from src.services.profile_evidence import build_candidate_evidence_context
from src.tools.deadline_checker import verify_deadline
from src.tools.eligibility_checker import check_student_eligibility
from src.tools.opportunity_search import search_opportunities

_env_path = Path(__file__).resolve().parent.parent.parent / ".env"
if _env_path.exists():
    load_dotenv(dotenv_path=_env_path)
else:
    load_dotenv()

default_session_store = SessionStore(max_turns=5)


def _format_pipeline_context(
    pipeline_context: Optional[list[PipelineOpportunityContext]],
) -> str:
    """Formats saved pipeline opportunities and eligibility snapshots for system grounding."""
    if not pipeline_context:
        return ""

    lines: list[str] = []
    for item in pipeline_context[:8]:
        parts = [f"- {item.title} @ {item.organization} [Stage: {item.status}]"]
        if item.deadline:
            parts.append(f"Deadline: {item.deadline}")
        if item.last_outcome:
            parts.append(f"Eligibility: {item.last_outcome}")
        if item.fit_score is not None:
            parts.append(f"Fit: {round(item.fit_score * 100)}%")
        line = " | ".join(parts)
        if item.blocking_reasons:
            line += f"\n  Blockers: {'; '.join(item.blocking_reasons[:3])}"
        if item.confirmation_prompts:
            line += f"\n  Needs confirmation: {'; '.join(item.confirmation_prompts[:3])}"
        if item.conflict_warnings:
            line += f"\n  Conflicts: {'; '.join(item.conflict_warnings[:2])}"
        lines.append(line)

    return "SAVED PIPELINE & LATEST ELIGIBILITY SNAPSHOTS:\n" + "\n".join(lines)


def _build_system_instruction(
    candidate: Optional[CandidateProfile],
    pipeline_context: Optional[list[PipelineOpportunityContext]] = None,
) -> str:
    """
    Constructs the system instruction, injecting confirmed CandidateProfile evidence
    and saved pipeline snapshots so core student facts survive sliding-window trimming.
    """
    base_instruction = (
        "You are the OpportunityHub Career Intelligence Agent. "
        "Help students discover opportunities, verify deadlines, explain eligibility blockers, "
        "and compare confirmed CV/profile evidence across multi-turn conversations.\n\n"
        "Rules:\n"
        "1. Use `search_opportunities` when the student asks to discover or find roles.\n"
        "2. Whenever discussing or recommending specific opportunities from search results, "
        "ALWAYS call BOTH `verify_deadline` and `check_student_eligibility` before stating "
        "whether the candidate can apply, and explicitly warn if a deadline is EXPIRED.\n"
        "3. If the student asks a 'what if' question (e.g., adding a skill), re-run "
        "`check_student_eligibility` with the hypothetical skill list rather than guessing.\n"
        "4. Answer follow-up questions using prior conversation context when appropriate, "
        "and never invent opportunities, skills, work authorization, experience, or deadlines.\n"
        "5. Never misrepresent student projects as formal employment experience, and never "
        "assume work authorization or sponsorship status from city/country of residence alone.\n"
        "6. When the student asks about their saved pipeline opportunities or eligibility gaps, "
        "ground your answer in the SAVED PIPELINE & LATEST ELIGIBILITY SNAPSHOTS below."
    )

    sections: list[str] = [base_instruction]

    if candidate is None:
        sections.append(
            "Current Candidate Profile: Not provided yet. Ask for their graduation year "
            "and skills if needed to run eligibility checks."
        )
    else:
        skills_str = ", ".join(candidate.skills) if candidate.skills else "None listed"
        core_lines = [
            "Current Candidate Profile (Persisted in Session):",
            f"- Name: {candidate.name}",
            f"- Location: {candidate.location or 'Not specified'}",
            f"- Graduation Year: {candidate.graduation_year}",
            f"- Education Level: {candidate.education_level}",
            f"- Target Role: {candidate.target_role or 'General'}",
            f"- Skills: {skills_str}",
        ]
        if candidate.experience_years is not None:
            core_lines.append(f"- Formal Experience Years: {candidate.experience_years}")

        evidence_text, assets, _ = build_candidate_evidence_context(candidate)
        if assets:
            core_lines.append(f"- Confirmed Assets: {', '.join(assets)}")
        if candidate.cv_summary:
            core_lines.append(f"- CV Summary Highlights: {candidate.cv_summary[:500]}")

        profile_block = "\n".join(core_lines)
        if evidence_text:
            profile_block += f"\n\nCONFIRMED PROFILE & CV EVIDENCE:\n{evidence_text}"
        sections.append(profile_block)

    pipeline_block = _format_pipeline_context(pipeline_context)
    if pipeline_block:
        sections.append(pipeline_block)

    return "\n\n".join(sections)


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
    if request.pipeline_context is not None:
        active_store.set_pipeline_context(request.session_id, request.pipeline_context)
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
            system_instruction=_build_system_instruction(
                session.candidate, session.pipeline_context
            ),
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