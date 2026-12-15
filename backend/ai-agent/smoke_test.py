import os
from dotenv import load_dotenv
from google import genai
from src.services.gemini_client import get_primary_model

# 1. Load the secret API key from .env
load_dotenv()
api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    raise ValueError("GEMINI_API_KEY is missing! Check your .env file.")

# 2. Initialize the official GenAI client
client = genai.Client(api_key=api_key)

print("Connecting to Gemini...")

# 3. Call the model
response = client.models.generate_content(
    model=get_primary_model(),
    contents="Hello! Confirm that you are ready to power the OpportunityHub AI agent in one sentence.",
)

print("\n--- Gemini Response ---")
print(response.text)
print("------------------------")
print("✅ Smoke test passed! Python environment & Gemini SDK are ready.")