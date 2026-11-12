import os
from dotenv import load_dotenv
from google import genai
from google.genai import types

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
    client: genai.Client = None
) -> AssessmentResult:
    """
    Assesses a candidate's fit for an opportunity using a ReAct multi-tool agent.
    Returns a typed AssessmentResult with full execution trace.
    """
    if client is None:
        client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

    # 1. Equip the Agent with deterministic tools
    tools = [verify_deadline, check_student_eligibility]

    chat = client.chats.create(
        model="gemini-2.5-flash",
        config=types.GenerateContentConfig(
            tools=tools,
            temperature=0.0,
            system_instruction=(
                "You are the OpportunityHub Career Intelligence Agent. "
                "Assess whether the candidate meets the opportunity requirements. "
                "You MUST invoke your tools to verify deadline and check eligibility. "
                "Do not guess. Ground your final response strictly in the tool outputs."
            ),
        ),
    )

    # 2. Construct the Scoped Query from Typed Pydantic Objects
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

    # 3. Agent executes ReAct turns
    response = chat.send_message(query)

       # 4. Extract the ReAct Trace with Parallel Tool Matching
    trace = AgentExecutionTrace(user_query=query, final_answer=response.text)
    step_num = 1
    
    days_left = 0
    deadline_status = "UNKNOWN"
    matched_skills = []
    missing_skills = []
    is_eligible = False

    for message in chat.get_history():
        for part in message.parts:
            if part.function_call:
                # Record the ACTION
                trace.steps.append(ReActStep(
                    step_number=step_num,
                    action=part.function_call.name,
                    tool_input=dict(part.function_call.args),
                    observation={}
                ))
                step_num += 1
            elif part.function_response:
                # Match the OBSERVATION to the step with the matching tool name!
                resp_name = part.function_response.name
                obs = dict(part.function_response.response)
                
                # Find the step that called this tool and doesn't have an observation yet
                for step in trace.steps:
                    if step.action == resp_name and not step.observation:
                        step.observation = obs
                        break

                # Extract facts for our typed AssessmentResult
                res = obs.get("result", obs)
                if resp_name == "verify_deadline":
                    days_left = res.get("days_remaining", 0)
                    deadline_status = res.get("status", "UNKNOWN")
                elif resp_name == "check_student_eligibility":
                    matched_skills = res.get("matched_skills", [])
                    missing_skills = res.get("missing_skills", [])
                    eligibility_passed = res.get("is_eligible", False)

    # Candidate is eligible only if rules passed AND deadline is active
    is_eligible = eligibility_passed and (deadline_status == "ACTIVE")

    # 5. Return typed AssessmentResult
    return AssessmentResult(
        candidate_name=candidate.name,
        opportunity_title=opportunity.title,
        is_eligible=is_eligible,
        deadline_status=deadline_status,
        days_remaining=days_left,
        matched_skills=matched_skills,
        missing_skills=missing_skills,
        verdict_summary=response.text,
        trace=trace
    )
    # 5. Return typed AssessmentResult
    return AssessmentResult(
        candidate_name=candidate.name,
        opportunity_title=opportunity.title,
        is_eligible=is_eligible,
        deadline_status=deadline_status,
        days_remaining=days_left,
        matched_skills=matched_skills,
        missing_skills=missing_skills,
        verdict_summary=response.text,
        trace=trace
    )