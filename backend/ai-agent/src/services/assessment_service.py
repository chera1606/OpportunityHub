import os
from dotenv import load_dotenv
from google import genai
from google.genai import types

from src.guardrails.safety import build_tool_loop_config
from src.schemas.profile import CandidateProfile
from src.schemas.opportunity import OpportunitySchema
from src.schemas.assessment import AssessmentResult
from src.schemas.trace import ReActStep, AgentExecutionTrace
from src.tools.deadline_checker import verify_deadline
from src.tools.eligibility_checker import check_student_eligibility

load_dotenv()


def assess_candidate_for_opportunity(
    candidate: CandidateProfile,
    opportunity: OpportunitySchema,
    client: genai.Client = None,
) -> AssessmentResult:
    """
    Assesses a candidate's fit for an opportunity using a ReAct multi-tool agent.
    Returns a typed AssessmentResult with full execution trace.
    """
    if client is None:
        client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

    tools = [verify_deadline, check_student_eligibility]

    chat = client.chats.create(
        model="gemini-2.5-flash",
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

    query = f"""
Candidate Profile:
- Name: {candidate.name}
- Graduation Year: {candidate.graduation_year}
- Skills: {candidate.skills}
- Education Level: {candidate.education_level}

Opportunity Details:
- Title: {opportunity.title}
- Organization: {opportunity.organization}
- Deadline: {opportunity.deadline or 'Not specified'}
- Eligible Graduation Years: {opportunity.target_graduation_years}
- Mandatory Skills: {opportunity.mandatory_skills}

Task: Assess if {candidate.name} is eligible and if the deadline is active.
"""

    response = chat.send_message(query)
    reply_text = response.text or ""

    trace = AgentExecutionTrace(user_query=query, final_answer=reply_text)
    step_num = 1

    days_left = 0
    deadline_status = "UNKNOWN"
    matched_skills = []
    missing_skills = []
    eligibility_passed = False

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
                if resp_name == "verify_deadline":
                    days_left = res.get("days_remaining", 0)
                    deadline_status = res.get("status", "UNKNOWN")
                elif resp_name == "check_student_eligibility":
                    matched_skills = res.get("matched_skills", [])
                    missing_skills = res.get("missing_skills", [])
                    eligibility_passed = res.get("is_eligible", False)

    is_eligible = eligibility_passed and (deadline_status == "ACTIVE")

    return AssessmentResult(
        candidate_name=candidate.name,
        opportunity_title=opportunity.title,
        is_eligible=is_eligible,
        deadline_status=deadline_status,
        days_remaining=days_left,
        matched_skills=matched_skills,
        missing_skills=missing_skills,
        verdict_summary=reply_text,
        trace=trace,
    )