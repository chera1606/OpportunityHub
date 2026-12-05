import os
from pathlib import Path
from typing import Callable, Optional
from dotenv import load_dotenv
from google import genai

from src.schemas.opportunity import OpportunitySchema, OpportunityType
from src.vectorstore.opportunity_store import (
    OpportunityVectorStore,
    cosine_similarity,
    format_opportunity_for_embedding,
)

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
        target_graduation_years=[2027, 2028],
    ),
    OpportunitySchema(
        title="Cloud Infrastructure & DevOps Internship",
        organization="Amazon Web Services",
        opportunity_type=OpportunityType.INTERNSHIP,
        deadline="2026-12-15",
        is_remote=True,
        location="Remote",
        mandatory_skills=["Linux", "Docker", "Kubernetes", "Terraform"],
        target_graduation_years=[2026, 2027],
    ),
    OpportunitySchema(
        title="Frontend Web Engineering Internship",
        organization="Stripe",
        opportunity_type=OpportunityType.INTERNSHIP,
        deadline="2026-10-31",
        is_remote=True,
        location="San Francisco, CA",
        mandatory_skills=["React", "TypeScript", "Tailwind CSS"],
        target_graduation_years=[2027, 2028],
    ),
    OpportunitySchema(
        title="Cybersecurity Threat Intelligence Fellow",
        organization="CrowdStrike",
        opportunity_type=OpportunityType.FELLOWSHIP,
        deadline="2026-09-01",
        is_remote=False,
        location="Austin, TX",
        mandatory_skills=["Network Security", "Python", "Linux"],
        target_graduation_years=[2026, 2027],
    ),
    OpportunitySchema(
        title="Quantitative Algorithmic Trading Internship",
        organization="Jane Street",
        opportunity_type=OpportunityType.INTERNSHIP,
        deadline="2026-12-31",
        is_remote=False,
        location="New York, NY",
        mandatory_skills=["C++", "Algorithms", "Probability"],
        target_graduation_years=[2027],
    ),
]

# Shared persistent vector store for the AI Agent service
default_vector_store = OpportunityVectorStore()


def get_embedding(text: str, client: Optional[genai.Client] = None) -> list[float]:
    """Generates a dense vector for input text using Google's gemini-embedding-001."""
    if client is None:
        client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

    response = client.models.embed_content(
        model="gemini-embedding-001",
        contents=text,
    )
    return response.embeddings[0].values


def ensure_catalog_indexed(
    store: Optional[OpportunityVectorStore] = None,
    catalog: Optional[list[OpportunitySchema]] = None,
    embed_fn: Optional[Callable[[str], list[float]]] = None,
    client: Optional[genai.Client] = None,
) -> dict[str, int]:
    """
    Idempotently seeds the persistent vector store with OPPORTUNITY_CATALOG.
    Already-indexed opportunities with unchanged content hashes are skipped.
    """
    active_store = store if store is not None else default_vector_store
    target_catalog = catalog if catalog is not None else OPPORTUNITY_CATALOG
    active_embed_fn = embed_fn if embed_fn is not None else (
        lambda text: get_embedding(text, client=client)
    )
    return active_store.upsert_many(target_catalog, active_embed_fn)


def _format_matches(
    scored_opportunities: list[tuple[float, OpportunitySchema]],
) -> list[dict]:
    return [
        {
            "relevance_score": round(score, 4),
            "title": opp.title,
            "organization": opp.organization,
            "opportunity_type": opp.opportunity_type.value,
            "deadline": opp.deadline,
            "is_remote": opp.is_remote,
            "location": opp.location,
            "mandatory_skills": opp.mandatory_skills,
            "target_graduation_years": opp.target_graduation_years,
            "source_url": opp.source_url,
            "source_name": opp.source_name,
            "description_summary": opp.description_summary,
        }
        for score, opp in scored_opportunities
    ]


def search_opportunities_internal(
    query: str,
    top_k: int = 3,
    remote_only: bool = False,
    opportunity_type: Optional[str] = None,
    client: Optional[genai.Client] = None,
    catalog: Optional[list[OpportunitySchema]] = None,
    store: Optional[OpportunityVectorStore] = None,
) -> dict:
    """
    Internal search implementation supporting dependency injection for tests
    and persistent pre-indexed retrieval in production.
    """
    if not query.strip():
        return {
            "query": query,
            "total_matches": 0,
            "results": [],
            "message": "Query string is empty.",
        }

    try:
        query_vector = get_embedding(query, client=client)

        # If a custom in-memory catalog was passed without a store (e.g. unit tests),
        # search that isolated catalog directly without touching data/opportunities.db.
        if catalog is not None and store is None:
            scored: list[tuple[float, OpportunitySchema]] = []
            for opp in catalog:
                if remote_only and not opp.is_remote:
                    continue
                if opportunity_type and opp.opportunity_type.value != opportunity_type.strip().lower():
                    continue
                opp_text = format_opportunity_for_embedding(opp)
                opp_vector = get_embedding(opp_text, client=client)
                scored.append((cosine_similarity(query_vector, opp_vector), opp))

            scored.sort(key=lambda item: item[0], reverse=True)
            formatted_results = _format_matches(scored[:top_k])
        else:
            active_store = store if store is not None else default_vector_store
            ensure_catalog_indexed(
                store=active_store,
                catalog=catalog,
                client=client,
            )
            top_matches = active_store.search(
                query_vector=query_vector,
                top_k=top_k,
                remote_only=remote_only,
                opportunity_type=opportunity_type,
            )
            formatted_results = _format_matches(top_matches)

        return {
            "query": query,
            "total_matches": len(formatted_results),
            "results": formatted_results,
        }

    except Exception as e:
        return {
            "error": f"Failed to search opportunities: {str(e)}",
            "results": [],
        }


def search_opportunities(
    query: str,
    top_k: int = 3,
    remote_only: bool = False,
    opportunity_type: Optional[str] = None,
) -> dict:
    """
    Searches the persistent opportunity vector index for relevant internships,
    scholarships, and fellowships matching the student's background and filters.

    Args:
        query: Natural language search query or student background description.
        top_k: Number of most relevant opportunities to return (default is 3).
        remote_only: Set True to return only remote opportunities.
        opportunity_type: Optional filter ('internship', 'fellowship', 'scholarship', 'job').

    Returns:
        dict containing matched opportunities, their relevance scores, and metadata.
    """
    return search_opportunities_internal(
        query=query,
        top_k=top_k,
        remote_only=remote_only,
        opportunity_type=opportunity_type,
    )