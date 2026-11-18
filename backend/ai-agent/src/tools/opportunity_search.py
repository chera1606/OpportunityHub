import os
import math
from pathlib import Path
from typing import Optional
from dotenv import load_dotenv
from google import genai

from src.schemas.opportunity import OpportunitySchema, OpportunityType

# Robustly find .env file whether run from repo root or backend/ai-agent/
_env_path = Path(__file__).resolve().parent.parent.parent / ".env"
if _env_path.exists():
    load_dotenv(dotenv_path=_env_path)
else:
    load_dotenv()

# Pre-seeded catalog of opportunities
OPPORTUNITY_CATALOG: list[OpportunitySchema] = [
    OpportunitySchema(
        title="DeepMind Research Scientist Fellowship",
        organization="Google DeepMind",
        opportunity_type=OpportunityType.FELLOWSHIP,
        deadline="2026-11-30",
        is_remote=False,
        location="London, UK",
        mandatory_skills=["Python", "PyTorch", "Deep Learning"],
        target_graduation_years=[2027, 2028]
    ),
    OpportunitySchema(
        title="Cloud Infrastructure & DevOps Internship",
        organization="Amazon Web Services",
        opportunity_type=OpportunityType.INTERNSHIP,
        deadline="2026-12-15",
        is_remote=True,
        location="Remote",
        mandatory_skills=["Linux", "Docker", "Kubernetes", "Terraform"],
        target_graduation_years=[2026, 2027]
    ),
    OpportunitySchema(
        title="Frontend Web Engineering Internship",
        organization="Stripe",
        opportunity_type=OpportunityType.INTERNSHIP,
        deadline="2026-10-31",
        is_remote=True,
        location="San Francisco, CA",
        mandatory_skills=["React", "TypeScript", "Tailwind CSS"],
        target_graduation_years=[2027, 2028]
    ),
    OpportunitySchema(
        title="Cybersecurity Threat Intelligence Fellow",
        organization="CrowdStrike",
        opportunity_type=OpportunityType.FELLOWSHIP,
        deadline="2026-09-01",  # Expired deadline for testing
        is_remote=False,
        location="Austin, TX",
        mandatory_skills=["Network Security", "Python", "Linux"],
        target_graduation_years=[2026, 2027]
    ),
    OpportunitySchema(
        title="Quantitative Algorithmic Trading Internship",
        organization="Jane Street",
        opportunity_type=OpportunityType.INTERNSHIP,
        deadline="2026-12-31",
        is_remote=False,
        location="New York, NY",
        mandatory_skills=["C++", "Algorithms", "Probability"],
        target_graduation_years=[2027]
    )
]


def cosine_similarity(v1: list[float], v2: list[float]) -> float:
    """
    Calculates the cosine similarity between two dense float vectors.
    Formula: (v1 . v2) / (||v1|| * ||v2||)
    Returns a score between -1.0 and 1.0 (higher = semantically closer).
    """
    if not v1 or not v2 or len(v1) != len(v2):
        return 0.0

    dot_product = sum(a * b for a, b in zip(v1, v2))
    norm_v1 = math.sqrt(sum(a * a for a in v1))
    norm_v2 = math.sqrt(sum(b * b for b in v2))

    if norm_v1 == 0.0 or norm_v2 == 0.0:
        return 0.0

    return dot_product / (norm_v1 * norm_v2)


def get_embedding(text: str, client: Optional[genai.Client] = None) -> list[float]:
    """
    Generates a dense vector for input text using Google's gemini-embedding-001.
    """
    if client is None:
        client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

    response = client.models.embed_content(
        model="gemini-embedding-001",
        contents=text
    )
    return response.embeddings[0].values


def _format_opportunity_for_embedding(opp: OpportunitySchema) -> str:
    """
    Converts an OpportunitySchema into a rich semantic string for indexing.
    """
    skills_text = ", ".join(opp.mandatory_skills)
    remote_text = "Remote" if opp.is_remote else f"On-site ({opp.location})"
    return (
        f"Title: {opp.title}. "
        f"Organization: {opp.organization}. "
        f"Type: {opp.opportunity_type.value}. "
        f"Required Skills: {skills_text}. "
        f"Workplace: {remote_text}."
    )


def search_opportunities_internal(
    query: str,
    top_k: int = 3,
    client: Optional[genai.Client] = None,
    catalog: Optional[list[OpportunitySchema]] = None
) -> dict:
    """
    Internal implementation of opportunity search supporting dependency injection
    for testing (mock client or custom catalog).
    """
    target_catalog = catalog if catalog is not None else OPPORTUNITY_CATALOG

    if not query.strip():
        return {
            "query": query,
            "total_matches": 0,
            "results": [],
            "message": "Query string is empty."
        }

    try:
        # 1. Embed the search query
        query_vector = get_embedding(query, client=client)

        # 2. Score every opportunity in catalog using Cosine Similarity
        scored_opportunities: list[tuple[float, OpportunitySchema]] = []
        for opp in target_catalog:
            opp_text = _format_opportunity_for_embedding(opp)
            opp_vector = get_embedding(opp_text, client=client)
            score = cosine_similarity(query_vector, opp_vector)
            scored_opportunities.append((score, opp))

        # 3. Sort descending by similarity score
        scored_opportunities.sort(key=lambda item: item[0], reverse=True)

        # 4. Take top_k results
        top_matches = scored_opportunities[:top_k]

        formatted_results = [
            {
                "relevance_score": round(score, 4),
                "title": opp.title,
                "organization": opp.organization,
                "opportunity_type": opp.opportunity_type.value,
                "deadline": opp.deadline,
                "is_remote": opp.is_remote,
                "location": opp.location,
                "mandatory_skills": opp.mandatory_skills,
                "target_graduation_years": opp.target_graduation_years
            }
            for score, opp in top_matches
        ]

        return {
            "query": query,
            "total_matches": len(formatted_results),
            "results": formatted_results
        }

    except Exception as e:
        return {
            "error": f"Failed to search opportunities: {str(e)}",
            "results": []
        }


def search_opportunities(query: str, top_k: int = 3) -> dict:
    """
    Searches the opportunity catalog for relevant internships, scholarships,
    and fellowships matching the student's background, skills, or search query.

    Args:
        query: Natural language search query or student background description
               (e.g., 'sophomore interested in deep learning and neural networks').
        top_k: Number of most relevant opportunities to return (default is 3).

    Returns:
        dict containing matched opportunities, their relevance scores, and metadata.
    """
    return search_opportunities_internal(query=query, top_k=top_k)
