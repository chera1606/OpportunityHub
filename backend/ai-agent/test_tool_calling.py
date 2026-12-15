import os
from dotenv import load_dotenv
from google import genai
from google.genai import types
from src.tools.deadline_checker import verify_deadline
from src.services.gemini_client import get_primary_model

load_dotenv()
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

# 1. Create a stateful Chat agent equipped with our tool
chat = client.chats.create(
    model=get_primary_model(),
    config=types.GenerateContentConfig(
        tools=[verify_deadline],
        temperature=0.0,
    ),
)

user_question = "The EthioTech internship has a deadline of 2026-12-15. Can I still apply today, and how much time do I have left?"

print(f"User Question: '{user_question}'\n")
print("Agent is reasoning and executing tools...\n")

# 2. Send the message through the Chat session
response = chat.send_message(user_question)

# 3. Print the Agent's Final Grounded Response
print("--- Final Agent Response ---")
print(response.text)
print("----------------------------\n")

# 4. Inspect the Agent's Memory / Tool Execution Trace!
print(" Inspecting Agent Execution Trace (ReAct):")
for message in chat.get_history():
    for part in message.parts:
        if part.function_call:
            print(f"   [ACTION / TOOL CALL] Called '{part.function_call.name}' with args: {part.function_call.args}")
        elif part.function_response:
            print(f"   [OBSERVATION / TOOL RESULT] Received: {part.function_response.response}")