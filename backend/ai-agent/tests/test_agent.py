import os
from dotenv import load_dotenv
from google import genai
from google.genai import types
import pytest

from src.tools.deadline_checker import verify_deadline
from src.tools.eligibility_checker import check_student_eligibility

load_dotenv()

@pytest.mark.live_eval
def test_agent_rejects_ineligible_student():
    """
    EVAL TEST: Ensure Gemini calls the eligibility tool and rejects
    a candidate who does not meet the graduation year requirement.
    """
    # 1. Initialize the Agent
    client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
    tools_list = [verify_deadline, check_student_eligibility]
    
    chat = client.chats.create(
        model="gemini-2.5-flash",
        config=types.GenerateContentConfig(
            tools=tools_list,
            temperature=0.0,
            system_instruction="You are an opportunity eligibility assessor. Always use tools to verify facts."
        ),
    )

    # 2. Ineligible Candidate Prompt (Bob graduated in 2020)
    query = """
    Candidate: Bob
    Graduation Year: 2020
    Skills: Python, SQL
    
    Opportunity: EthioTech Summer Internship
    Deadline: 2026-12-15
    Eligible Graduation Years: [2027, 2028]
    Required Skills: ['Python', 'SQL']
    
    Question: Assess if Bob is eligible for this opportunity.
    """
    
    # 3. Agent executes
    response = chat.send_message(query)
    response_text = response.text.lower()

    # 4. Trajectory Eval: Verify the agent actually invoked our tool!
    tool_was_called = False
    for message in chat.get_history():
        for part in message.parts:
            if part.function_call and part.function_call.name == "check_student_eligibility":
                tool_was_called = True
                # Verify arguments sent by the model
                assert part.function_call.args["student_grad_year"] == 2020
    
    assert tool_was_called, "Evaluation Failed: Agent guessed instead of calling check_student_eligibility!"

    # 5. Outcome Eval: Verify the final answer correctly rejects the candidate
    assert any(phrase in response_text for phrase in ["not eligible", "cannot apply", "ineligible", "does not meet"]), (
        f"Evaluation Failed: Agent failed to reject ineligible student! Response: {response.text}"
    )