import logging
import os
from typing import Optional

logger = logging.getLogger(__name__)
from dotenv import load_dotenv
from google import genai
from google.genai import types

from src.guardrails.safety import build_tool_loop_config
from src.services.gemini_client import create_and_send_chat_with_retry
from src.schemas.profile import CandidateProfile
from src.schemas.opportunity import (
    OpportunitySchema,
    compute_canonical_opportunity_id,
    compute_fingerprint_key,
)
from src.schemas.assessment import AssessmentResult
from src.schemas.trace import ReActStep, AgentExecutionTrace
from src.services.eligibility_engine import (
    compute_opportunity_fit,
    evaluate_eligibility,
    extract_skill_summary,
)
from src.tools.deadline_checker import verify_deadline
from src.tools.eligibility_checker import check_student_eligibility
from src.vectorstore.opportunity_store import OpportunityVectorStore

load_dotenv()


def assess_candidate_for_opportunity(
    candidate: CandidateProfile,
    opportunity: OpportunitySchema,
    client: Optional[genai.Client] = None,
    store: Optional[OpportunityVectorStore] = None,
) -> AssessmentResult:
    """
    Assesses a candidate for an opportunity.
    Deterministic Tier-1/2/3 eligibility and explainable Fit are computed by
    eligibility_engine; ReAct tool traces are preserved when Gemini/mock client runs.
    """
    opp_id = opportunity.opportunity_id or compute_canonical_opportunity_id(
        organization=opportunity.organization,
        title=opportunity.title,
        source_name=opportunity.source_name,
        external_id=opportunity.external_id,
        source_url=opportunity.source_url,
    )
    fingerprint = opportunity.fingerprint_key or compute_fingerprint_key(
        opportunity.organization, opportunity.title
    )
    normalized_opp = opportunity.model_copy(
        update={"opportunity_id": opp_id, "fingerprint_key": fingerprint}
    )

    peers: list[OpportunitySchema] = []
    if store is not None:
        peers = store.find_by_fingerprint(fingerprint)

    eligibility_report = evaluate_eligibility(
        candidate=candidate,
        opp=normalized_opp,
        peer_opportunities=peers,
    )
    fit_assessment = compute_opportunity_fit(
        candidate=candidate,
        opp=normalized_opp,
        semantic_similarity=0.5,
    )
    deadline_res = verify_deadline(normalized_opp.deadline)
    matched_skills, missing_skills = extract_skill_summary(eligibility_report)

    query = f"""
Candidate Profile:
- Name: {candidate.name}
- Graduation Year: {candidate.graduation_year}
- Skills: {candidate.skills}
- Education Level: {candidate.education_level}

Opportunity Details:
- Title: {normalized_opp.title}
- Organization: {normalized_opp.organization}
- Deadline: {normalized_opp.deadline or 'Not specified'}
- Eligible Graduation Years: {normalized_opp.target_graduation_years}
- Mandatory Skills: {normalized_opp.mandatory_skills}

Task: Assess if {candidate.name} is eligible and if the deadline is active.
"""

    reply_text = ""
    trace = AgentExecutionTrace(user_query=query, final_answer="")

    active_client = client
    if active_client is None and os.getenv("GEMINI_API_KEY"):
        try:
            active_client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
        except Exception as exc:
            logger.warning("Failed to initialize Gemini client for assessment: %s", exc)
            active_client = None

    if active_client is not None:
        try:
            tools = [verify_deadline, check_student_eligibility]
            chat, response = create_and_send_chat_with_retry(
                active_client,
                message=query,
                config=types.GenerateContentConfig(
                    tools=tools,
                    temperature=0.0,
                    automatic_function_calling=build_tool_loop_config(),
                    system_instruction=(
                        "You are the OpportunityHub Career Intelligence Agent. "
                        "Assess whether the candidate meets the opportunity requirements. "
                        "You MUST invoke your tools to verify deadline and check eligibility. "
                        "Do not guess or assume candidate skills. Ground your final response strictly in tool outputs."
                    ),
                ),
            )
            reply_text = response.text or ""

            step_num = 1
            for message in chat.get_history():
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
        except Exception:
            # Preserve deterministic assessment if LLM narration is unavailable offline
            if client is not None:
                raise

    if not reply_text.strip():
        reply_text = (
            f"{eligibility_report.summary} {fit_assessment.explanation}"
        ).strip()
        if not trace.steps:
            trace.steps.append(
                ReActStep(
                    step_number=1,
                    action="evaluate_eligibility_engine",
                    tool_input={
                        "opportunity_id": opp_id,
                        "schema_version": normalized_opp.schema_version,
                    },
                    observation={
                        "outcome": eligibility_report.outcome,
                        "fit_score": fit_assessment.score,
                        "engine_version": eligibility_report.engine_version,
                    },
                )
            )
    trace.final_answer = reply_text

    return AssessmentResult(
        candidate_name=candidate.name,
        opportunity_title=normalized_opp.title,
        opportunity_id=opp_id,
        external_id=normalized_opp.external_id,
        is_eligible=(eligibility_report.outcome == "ELIGIBLE"),
        deadline_status=deadline_res["status"],
        days_remaining=deadline_res["days_remaining"],
        matched_skills=matched_skills,
        missing_skills=missing_skills,
        verdict_summary=reply_text,
        eligibility=eligibility_report,
        fit=fit_assessment,
        trace=trace,
    )