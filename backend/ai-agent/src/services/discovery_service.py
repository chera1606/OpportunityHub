import os
from pathlib import Path
from typing import Optional
from dotenv import load_dotenv
from google import genai
from google.genai import types

from src.schemas.profile import CandidateProfile
from src.schemas.discovery import OpportunityRecommendation, DiscoveryResult
from src.schemas.trace import ReActStep, AgentExecutionTrace
from src.tools.deadline_checker import verify_deadline
from src.tools.eligibility_checker import check_student_eligibility
from src.tools.opportunity_search import search_opportunities

# Robustly load .env file
_env_path = Path(__file__).resolve().parent.parent.parent / ".env"
if _env_path.exists():
    load_dotenv(dotenv_path=_env_path)
else:
    load_dotenv()


def discover_and_assess_opportunities(
    candidate: CandidateProfile,
    top_k: int = 2,
    client: Optional[genai.Client] = None
) -> DiscoveryResult:
    """
    Autonomous ReAct agent that:
    1. Semantically searches the catalog for opportunities matching candidate profile.
    2. Autonomously verifies application deadlines for each match.
    3. Autonomously validates student graduation year and mandatory skill requirements.
    4. Returns a typed DiscoveryResult with structured recommendations and complete audit trace.
    """
    if client is None:
        client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

    # 1. Equip the agent with all 3 tools
    tools = [search_opportunities, verify_deadline, check_student_eligibility]

    # 2. System Instruction enforcing the ReAct tool-chaining sequence
    system_instruction = (
        "You are the OpportunityHub Career Intelligence Agent. "
        "Your goal is to discover and validate the best opportunities for a student.\n\n"
        "Strict Workflow Rules:\n"
        "1. First, call `search_opportunities` using a query describing the candidate's skills and interests.\n"
        "2. For EACH opportunity returned by the search, invoke `verify_deadline` to check if its deadline is active.\n"
        "3. For EACH opportunity returned, invoke `check_student_eligibility` with the candidate's details and opportunity requirements.\n"
        "4. Synthesize your final grounded response: summarize which opportunities they are eligible for, "
        "which ones they should avoid (e.g. expired deadlines or missing skills), and why."
    )

    chat = client.chats.create(
        model="gemini-2.5-flash",
        config=types.GenerateContentConfig(
            tools=tools,
            temperature=0.0,
            system_instruction=system_instruction
        )
    )

    # 3. Construct Candidate Query
    skills_str = ", ".join(candidate.skills)
    prompt = (
        f"Candidate Name: {candidate.name}\n"
        f"Graduation Year: {candidate.graduation_year}\n"
        f"Education Level: {candidate.education_level}\n"
        f"Technical Skills: {skills_str}\n\n"
        f"Task: Search for top {top_k} matching opportunities for {candidate.name}, "
        f"verify deadlines, evaluate eligibility, and provide recommendations."
    )

    # 4. Agent executes ReAct turns
    response = chat.send_message(prompt)

    # 5. Flight Recorder: Extract ReAct Trace and Structured Findings
    trace = AgentExecutionTrace(user_query=prompt, final_answer=response.text)
    step_num = 1

    recommendations_map: dict[str, OpportunityRecommendation] = {}
    opp_skills_map: dict[str, set[str]] = {}

    for message in chat.get_history():
        for part in message.parts:
            if part.function_call:
                trace.steps.append(ReActStep(
                    step_number=step_num,
                    action=part.function_call.name,
                    tool_input=dict(part.function_call.args),
                    observation={}
                ))
                step_num += 1

            elif part.function_response:
                resp_name = part.function_response.name
                obs = dict(part.function_response.response)

                # Match observation to the corresponding action step
                for step in trace.steps:
                    if step.action == resp_name and not step.observation:
                        step.observation = obs
                        break

                # Extract and correlate facts from tool observations
                res = obs.get("result", obs)

                if resp_name == "search_opportunities":
                    for item in res.get("results", []):
                        title = item.get("title", "")
                        recommendations_map[title] = OpportunityRecommendation(
                            title=title,
                            organization=item.get("organization", ""),
                            relevance_score=item.get("relevance_score", 0.0),
                            deadline=item.get("deadline"),
                            reasoning=""
                        )
                        opp_skills_map[title] = {s.strip().lower() for s in item.get("mandatory_skills", [])}

                elif resp_name == "verify_deadline":
                    d_date = res.get("deadline_date")
                    d_status = res.get("status", "UNKNOWN")
                    d_days = res.get("days_remaining", 0)
                    for rec in recommendations_map.values():
                        if rec.deadline == d_date:
                            rec.deadline_status = d_status
                            rec.days_remaining = d_days
                            if rec.matched_skills or rec.missing_skills:
                                rec.is_eligible = (len(rec.missing_skills) == 0) and (rec.deadline_status == "ACTIVE")

                elif resp_name == "check_student_eligibility":
                    matched = res.get("matched_skills", [])
                    missing = res.get("missing_skills", [])
                    passed = res.get("is_eligible", False)
                    call_required = {s.strip().lower() for s in (matched + missing)}
                    for title, rec in recommendations_map.items():
                        if opp_skills_map.get(title) == call_required:
                            rec.matched_skills = matched
                            rec.missing_skills = missing
                            rec.is_eligible = passed and (rec.deadline_status == "ACTIVE")

    # Finalize recommendations list
    recommendations_list = list(recommendations_map.values())

    return DiscoveryResult(
        candidate_name=candidate.name,
        recommendations=recommendations_list,
        summary=response.text,
        trace=trace
    )