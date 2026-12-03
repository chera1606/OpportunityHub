import os
from dotenv import load_dotenv
from google import genai
from google.genai import types

from src.guardrails.safety import validate_scraped_text
from src.schemas.opportunity import OpportunitySchema

load_dotenv()


def extract_opportunity_from_text(
    raw_text: str,
    client: genai.Client = None,
) -> OpportunitySchema:
    """
    Extracts structured opportunity details from unstructured text using Gemini
    constrained by OpportunitySchema.
    """
    cleaned_text = validate_scraped_text(raw_text)

    if client is None:
        client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

    prompt = (
        "Extract the opportunity details from the following announcement text. "
        "Pay special attention to eligible graduation years (extract as a list of integers, e.g. [2027, 2028]) "
        "and the application deadline (YYYY-MM-DD format):\n\n"
        f"{cleaned_text}"
    )

    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=OpportunitySchema,
            temperature=0.0,
        ),
    )

    return OpportunitySchema.model_validate_json(response.text)