import os
from dotenv import load_dotenv
from google import genai
from google.genai import types

# Import our Tools and Trace Schemas
from src.tools.deadline_checker import verify_deadline
from src.tools.eligibility_checker import check_student_eligibility
from src.schemas.trace import ReActStep, AgentExecutionTrace
from src.services.gemini_client import get_primary_model

# 1. Initialize Gemini Client
load_dotenv()
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

# 2. Equip the Agent with BOTH tools in its toolbox
tools_list = [verify_deadline, check_student_eligibility]

chat = client.chats.create(
    model=get_primary_model(),
    config=types.GenerateContentConfig(
        tools=tools_list,
        temperature=0.0, # Zero randomness: strictly deterministic tool selection
        system_instruction=(
            "You are the OpportunityHub Career Intelligence Agent. "
            "Your job is to assess student eligibility for opportunities with 100% factual accuracy. "
            "You MUST use your tools to verify deadlines and check eligibility. "
            "NEVER guess or assume. Always base your final answer on the tool observations."
        )
    ),
)

# 3. Define our real-world student and opportunity scenario
student_query = """
Candidate Profile:
- Name: Alex
- Graduation Year: 2028
- Skills: Python, SQL, Git

Opportunity Details:
- Opportunity: EthioTech Summer Internship
- Deadline: 2026-12-15
- Eligible Graduation Years: [2027, 2028]
- Required Mandatory Skills: ['Python', 'SQL']

Question: Assess whether Alex can apply. Check if the deadline is active and if Alex meets all criteria.
"""

print("🚀 Running OpportunityHub Multi-Tool ReAct Agent...\n")
response = chat.send_message(student_query)

# 4. CAPTURE THE ReAct TRACE FROM CHAT MEMORY
trace = AgentExecutionTrace(user_query=student_query, final_answer=response.text)

step_counter = 1
for message in chat.get_history():
    for part in message.parts:
        if part.function_call:
            # We captured an ACTION
            step = ReActStep(
                step_number=step_counter,
                action=part.function_call.name,
                tool_input=dict(part.function_call.args),
                observation={} # Will be populated in the next observation part
            )
            trace.steps.append(step)
            step_counter += 1
        elif part.function_response:
            # We captured the corresponding OBSERVATION
            if trace.steps:
                trace.steps[-1].observation = dict(part.function_response.response)

# 5. DISPLAY THE AUDITABLE ReAct TRACE
print("=" * 60)
print("📋 AGENT AUDIT TRACE (ReAct Flight Recorder)")
print("=" * 60)
for step in trace.steps:
    print(f"\n🔹 Step {step.step_number}: Action -> {step.action}()")
    print(f"   Input Parameters: {step.tool_input}")
    print(f"   Tool Observation: {step.observation}")

print("\n" + "=" * 60)
print("🎯 FINAL GROUNDED AGENT VERDICT")
print("=" * 60)
print(trace.final_answer)