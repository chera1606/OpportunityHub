import logging
import os
from pathlib import Path
import threading
import time
from typing import Iterator, Optional
import uuid

logger = logging.getLogger(__name__)
from dotenv import load_dotenv
from google import genai
from google.genai import types

from src.guardrails.safety import build_tool_loop_config
from src.services.gemini_client import create_and_send_chat_with_retry
from src.schemas.profile import CandidateProfile
from src.schemas.opportunity import OpportunitySchema
from src.schemas.discovery import OpportunityRecommendation, DiscoveryResult
from src.schemas.stream import (
    DoneEvent,
    ProgressEvent,
    ResultEvent,
    StartEvent,
    StepEvent,
    StreamEvent,
)
from src.schemas.trace import ReActStep, AgentExecutionTrace
from src.services.eligibility_engine import (
    compute_opportunity_fit,
    evaluate_eligibility,
    extract_skill_summary,
)
from src.tools.deadline_checker import verify_deadline
from src.tools.eligibility_checker import check_student_eligibility
from src.tools.opportunity_search import (
    default_vector_store,
    search_opportunities,
    search_opportunities_internal,
)
from src.vectorstore.opportunity_store import OpportunityVectorStore

_env_path = Path(__file__).resolve().parent.parent.parent / ".env"
if _env_path.exists():
    load_dotenv(dotenv_path=_env_path)
else:
    load_dotenv()


def _recommendation_from_item(
    item: dict,
    candidate: CandidateProfile,
    all_items_opps: list[OpportunitySchema],
    store: Optional[OpportunityVectorStore] = None,
    user_id: Optional[str] = None,
) -> OpportunityRecommendation:
    opp_payload = dict(item)
    if "schema_version" not in opp_payload:
        opp_payload["schema_version"] = 2
    if "opportunity_type" not in opp_payload:
        opp_payload["opportunity_type"] = "internship"
    opp = OpportunitySchema.model_validate(opp_payload)

    peers: list[OpportunitySchema] = []
    if store is not None and opp.fingerprint_key:
        peers = store.find_by_fingerprint(opp.fingerprint_key, user_id=user_id)
    elif opp.fingerprint_key:
        peers = [p for p in all_items_opps if p.fingerprint_key == opp.fingerprint_key]

    report = evaluate_eligibility(candidate, opp, peer_opportunities=peers)
    semantic_score = float(item.get("relevance_score", 0.5) or 0.5)
    fit = compute_opportunity_fit(candidate, opp, semantic_similarity=semantic_score)
    deadline_res = verify_deadline(opp.deadline)
    matched, missing = extract_skill_summary(report)

    return OpportunityRecommendation(
        opportunity_id=opp.opportunity_id,
        external_id=opp.external_id,
        title=opp.title,
        organization=opp.organization,
        opportunity_type=opp.opportunity_type.value,
        is_remote=opp.is_remote,
        location=opp.location,
        mandatory_skills=list(opp.mandatory_skills),
        preferred_skills=list(opp.preferred_skills),
        target_graduation_years=list(opp.target_graduation_years),
        source_url=opp.source_url,
        source_name=opp.source_name,
        description_summary=opp.description_summary,
        relevance_score=semantic_score,
        deadline=opp.deadline,
        deadline_status=deadline_res["status"],
        days_remaining=deadline_res["days_remaining"],
        is_eligible=(report.outcome == "ELIGIBLE"),
        matched_skills=matched,
        missing_skills=missing,
        reasoning=report.summary,
        eligibility=report,
        fit=fit,
    )


def discover_and_assess_opportunities(
    candidate: CandidateProfile,
    top_k: int = 2,
    client: Optional[genai.Client] = None,
    store: Optional[OpportunityVectorStore] = None,
    user_id: Optional[str] = None,
) -> DiscoveryResult:
    """
    Hybrid ReAct + Deterministic Eligibility discovery pipeline:
    1. Retrieves semantic catalog candidates visible to `user_id`.
    2. Runs deterministic 3-tier eligibility (Tier 1/2/3) and independent Fit scoring
       keyed strictly by canonical `opportunity_id`.
    3. Preserves typed DiscoveryResult with full execution trace and evidence.
    """
    active_store = store if store is not None else default_vector_store
    skills_str = ", ".join(candidate.skills)
    prompt = (
        f"Candidate Name: {candidate.name}\n"
        f"Graduation Year: {candidate.graduation_year}\n"
        f"Education Level: {candidate.education_level}\n"
        f"Technical Skills: {skills_str}\n\n"
        f"Task: Search for top {top_k} matching opportunities for {candidate.name}, "
        f"verify deadlines, evaluate eligibility, and provide recommendations."
    )

    reply_text = ""
    trace = AgentExecutionTrace(user_query=prompt, final_answer="")
    recommendations_map: dict[str, OpportunityRecommendation] = {}
    search_result_items: list[dict] = []

    if client is None and active_store.count(user_id=user_id) == 0:
        empty_summary = (
            "No collected or analyzed opportunities indexed yet. "
            "Refresh your enabled feeds or analyze a job URL/post first."
        )
        trace.final_answer = empty_summary
        return DiscoveryResult(
            candidate_name=candidate.name,
            recommendations=[],
            summary=empty_summary,
            trace=trace,
        )

    active_client = client
    if active_client is None and os.getenv("GEMINI_API_KEY"):
        try:
            active_client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
        except Exception as exc:
            logger.warning("Failed to initialize Gemini client for discovery: %s", exc)
            active_client = None

    if active_client is not None:
        def search_user_opportunities(
            query: str,
            top_k: int = 3,
            remote_only: bool = False,
            opportunity_type: Optional[str] = None,
        ) -> dict:
            return search_opportunities_internal(
                query=query,
                top_k=top_k,
                remote_only=remote_only,
                opportunity_type=opportunity_type,
                store=active_store,
                user_id=user_id,
            )

        search_tool = search_opportunities if client is not None else search_user_opportunities
        search_tool.__name__ = "search_opportunities"
        tools = [search_tool, verify_deadline, check_student_eligibility]
        system_instruction = (
            "You are the OpportunityHub Career Intelligence Agent. "
            "Your goal is to discover and validate the best opportunities for a student.\n\n"
            "Strict Workflow Rules:\n"
            "1. First, call `search_opportunities` using a query describing the candidate's skills and interests.\n"
            "2. For EACH opportunity returned by the search, invoke `verify_deadline` to check if its deadline is active.\n"
            "3. For EACH opportunity returned, invoke `check_student_eligibility` with the candidate's details and opportunity requirements.\n"
            "4. Never invent or assume candidate skills or opportunity deadlines. "
            "Synthesize your final grounded response: summarize which opportunities they are eligible for, "
            "which ones they should avoid (e.g. expired deadlines or missing skills), and why."
        )
        try:
            chat, response = create_and_send_chat_with_retry(
                active_client,
                message=prompt,
                config=types.GenerateContentConfig(
                    tools=tools,
                    temperature=0.0,
                    automatic_function_calling=build_tool_loop_config(),
                    system_instruction=system_instruction,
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
                        res = obs.get("result", obs)
                        if resp_name == "search_opportunities":
                            search_result_items.extend(res.get("results", []))
        except Exception as exc:
            if client is not None:
                raise
            logger.warning("Gemini discovery ReAct loop failed; falling back to deterministic search: %s", exc)

    if not search_result_items and client is None:
        fallback_query = f"{candidate.target_role} {' '.join(candidate.skills)}".strip() or candidate.education_level
        fallback_search = search_opportunities_internal(
            query=fallback_query,
            top_k=top_k,
            store=active_store,
            user_id=user_id,
        )
        search_result_items = list(fallback_search.get("results", []))
        if not search_result_items:
            stored = active_store.list_all(user_id=user_id)[:top_k]
            search_result_items = [
                {**opp.model_dump(mode="json"), "relevance_score": 0.5}
                for opp in stored
            ]
        trace.steps.append(
            ReActStep(
                step_number=len(trace.steps) + 1,
                action="deterministic_discovery_fallback",
                tool_input={"query": fallback_query, "top_k": top_k},
                observation={"matched_count": len(search_result_items)},
            )
        )

    parsed_opps: list[OpportunitySchema] = []
    for item in search_result_items:
        opp_payload = dict(item)
        if "schema_version" not in opp_payload:
            opp_payload["schema_version"] = 2
        if "opportunity_type" not in opp_payload:
            opp_payload["opportunity_type"] = "internship"
        parsed_opps.append(OpportunitySchema.model_validate(opp_payload))

    for item, opp in zip(search_result_items, parsed_opps):
        key = opp.opportunity_id or f"{opp.organization}::{opp.title}"
        rec = _recommendation_from_item(
            item,
            candidate,
            parsed_opps,
            store=active_store if store is not None else None,
            user_id=user_id,
        )
        recommendations_map[key] = rec

    recommendations_list = list(recommendations_map.values())
    if not reply_text.strip():
        eligible_titles = [r.title for r in recommendations_list if r.eligibility and r.eligibility.outcome == "ELIGIBLE"]
        potential_titles = [r.title for r in recommendations_list if r.eligibility and r.eligibility.outcome == "POTENTIALLY_ELIGIBLE"]
        restricted_titles = [r.title for r in recommendations_list if r.eligibility and r.eligibility.outcome == "NOT_ELIGIBLE"]
        reply_text = (
            f"Assessed {len(recommendations_list)} opportunities for {candidate.name}: "
            f"{len(eligible_titles)} eligible, {len(potential_titles)} potentially eligible, "
            f"{len(restricted_titles)} restricted."
        )
    trace.final_answer = reply_text

    return DiscoveryResult(
        candidate_name=candidate.name,
        recommendations=recommendations_list,
        summary=reply_text,
        trace=trace,
    )


def iter_discover_and_assess_opportunities(
    candidate: CandidateProfile,
    top_k: int = 5,
    client: Optional[genai.Client] = None,
    store: Optional[OpportunityVectorStore] = None,
    user_id: Optional[str] = None,
    cancel_event: Optional[threading.Event] = None,
) -> Iterator[StreamEvent]:
    """
    Streaming discovery pipeline yielding plain-language steps, search progress,
    and each assessed `OpportunityRecommendation` (`result` event) live as it completes.
    """
    active_store = store if store is not None else default_vector_store
    is_cancelled = lambda: cancel_event is not None and cancel_event.is_set()
    run_id = f"discover_{uuid.uuid4().hex[:12]}"

    yield StartEvent(runId=run_id)

    t0 = time.perf_counter()
    yield StepEvent(id="profile", label="Reading your profile", status="running")
    yield StepEvent(
        id="profile",
        label="Reading your profile",
        status="done",
        detail=candidate.target_role or candidate.name,
        durationMs=max(1, int((time.perf_counter() - t0) * 1000)),
    )
    if is_cancelled():
        return

    if client is None and active_store.count(user_id=user_id) == 0:
        empty_summary = (
            "No collected or analyzed opportunities indexed yet. "
            "Refresh your enabled feeds or analyze a job URL/post first."
        )
        trace = AgentExecutionTrace(user_query=candidate.target_role or "", final_answer=empty_summary)
        yield DoneEvent(
            summary={"candidate_name": candidate.name, "summary": empty_summary, "total": 0},
            trace=trace,
        )
        return

    t1 = time.perf_counter()
    yield StepEvent(id="search", label="Searching indexed opportunities", status="running")
    query_str = f"{candidate.target_role} {' '.join(candidate.skills)}".strip() or candidate.education_level

    search_items: list[dict] = []
    if client is not None or os.getenv("GEMINI_API_KEY"):
        search_res = search_opportunities_internal(
            query=query_str,
            top_k=top_k,
            client=client,
            store=active_store,
            user_id=user_id,
        )
        search_items = list(search_res.get("results", []))

    if not search_items:
        stored = active_store.list_all(user_id=user_id)[:top_k]
        search_items = [
            {**opp.model_dump(mode="json"), "relevance_score": 0.5}
            for opp in stored
        ]

    yield StepEvent(
        id="search",
        label="Searching indexed opportunities",
        status="done",
        detail=f"Found {len(search_items)} candidate postings",
        durationMs=max(1, int((time.perf_counter() - t1) * 1000)),
    )
    if is_cancelled():
        return

    parsed_opps: list[OpportunitySchema] = []
    for item in search_items:
        opp_payload = dict(item)
        if "schema_version" not in opp_payload:
            opp_payload["schema_version"] = 2
        if "opportunity_type" not in opp_payload:
            opp_payload["opportunity_type"] = "internship"
        parsed_opps.append(OpportunitySchema.model_validate(opp_payload))

    total = len(search_items)
    t2 = time.perf_counter()
    yield StepEvent(
        id="evaluate",
        label=f"Checking eligibility & ranking ({total})",
        status="running",
    )

    recommendations_map: dict[str, OpportunityRecommendation] = {}
    for idx, (item, opp) in enumerate(zip(search_items, parsed_opps), start=1):
        if is_cancelled():
            yield DoneEvent(
                summary={
                    "candidate_name": candidate.name,
                    "summary": f"Cancelled after checking {len(recommendations_map)} matches.",
                    "total": len(recommendations_map),
                }
            )
            return

        yield ProgressEvent(done=idx - 1, total=total, stage="checking")
        key = opp.opportunity_id or f"{opp.organization}::{opp.title}"
        rec = _recommendation_from_item(
            item,
            candidate,
            parsed_opps,
            store=active_store if store is not None else None,
            user_id=user_id,
        )
        recommendations_map[key] = rec
        yield ResultEvent(kind="opportunity", data=rec)
        yield ProgressEvent(done=idx, total=total, stage="checked")

    recommendations_list = list(recommendations_map.values())
    eligible_count = sum(1 for r in recommendations_list if r.eligibility and r.eligibility.outcome == "ELIGIBLE")
    potential_count = sum(1 for r in recommendations_list if r.eligibility and r.eligibility.outcome == "POTENTIALLY_ELIGIBLE")
    restricted_count = sum(1 for r in recommendations_list if r.eligibility and r.eligibility.outcome == "NOT_ELIGIBLE")
    summary_text = (
        f"Assessed {len(recommendations_list)} opportunities for {candidate.name}: "
        f"{eligible_count} eligible, {potential_count} potentially eligible, {restricted_count} restricted."
    )

    yield StepEvent(
        id="evaluate",
        label=f"Checked eligibility for {len(recommendations_list)} postings",
        status="done",
        detail=f"{eligible_count} eligible · {potential_count} need confirmation",
        durationMs=max(1, int((time.perf_counter() - t2) * 1000)),
    )

    trace = AgentExecutionTrace(
        user_query=query_str,
        steps=[
            ReActStep(
                step_number=1,
                action="search_opportunities",
                tool_input={"query": query_str, "top_k": top_k},
                observation={"matched_count": len(search_items)},
            ),
            ReActStep(
                step_number=2,
                action="check_student_eligibility",
                tool_input={"evaluated": len(recommendations_list)},
                observation={"eligible": eligible_count, "potentially_eligible": potential_count},
            ),
        ],
        final_answer=summary_text,
    )

    yield DoneEvent(
        summary={
            "candidate_name": candidate.name,
            "summary": summary_text,
            "total": len(recommendations_list),
            "eligible": eligible_count,
            "potentially_eligible": potential_count,
            "restricted": restricted_count,
        },
        trace=trace,
    )