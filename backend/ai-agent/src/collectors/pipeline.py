import os
from pathlib import Path
from typing import Callable, Optional
from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from src.collectors.sources import (
    ArbeitnowSource,
    BaseOpportunitySource,
    RawOpportunityPost,
    RemotiveSource,
    build_search_terms,
    infer_remotive_categories,
)
from src.guardrails.safety import GuardrailViolation
from src.schemas.opportunity import OpportunitySchema
from src.schemas.profile import CandidateProfile
from src.services.extractor import extract_opportunity_from_text
from src.tools.opportunity_search import default_vector_store, get_embedding
from src.vectorstore.opportunity_store import OpportunityVectorStore

_env_path = Path(__file__).resolve().parent.parent.parent / ".env"
if _env_path.exists():
    load_dotenv(dotenv_path=_env_path)
else:
    load_dotenv()

REMOTIVE_CATEGORY_SLUGS = [
    "software-dev", "customer-support", "design", "marketing", "sales",
    "product", "business", "data", "devops", "finance-legal",
    "hr", "qa", "writing", "all-others",
]


class CollectionPlan(BaseModel):
    """Search keywords and categories tailored to any candidate profession."""
    search_keywords: list[str] = Field(
        description="5 to 8 lowercase job titles, domain terms, and skill synonyms for searching job feeds"
    )
    remotive_categories: list[str] = Field(
        default_factory=list,
        description="1 to 2 matching slugs from Remotive's valid category list"
    )


class CollectionReport(BaseModel):
    """Summary of one profile-driven opportunity collection run."""
    candidate_name: str
    search_keywords_used: list[str] = Field(default_factory=list)
    fetched_count: int = 0
    extracted_count: int = 0
    indexed_count: int = 0
    skipped_existing: int = 0
    blocked_count: int = 0
    failed_count: int = 0
    source_errors: list[str] = Field(default_factory=list)
    collected_opportunities: list[OpportunitySchema] = Field(default_factory=list)


def plan_collection_for_candidate(
    candidate: CandidateProfile,
    client: Optional[genai.Client] = None,
    use_llm_planner: bool = True,
) -> CollectionPlan:
    """
    Generates search keywords and source categories for ANY profession.
    Falls back to deterministic term extraction when use_llm_planner is False.
    """
    if not use_llm_planner:
        return CollectionPlan(
            search_keywords=build_search_terms(candidate),
            remotive_categories=infer_remotive_categories(candidate),
        )

    if client is None:
        client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

    skills_str = ", ".join(candidate.skills) if candidate.skills else "None listed"
    prompt = (
        "Generate job search keywords and matching category slugs for this person.\n"
        "They can be in ANY profession (engineering, healthcare, finance, trades, creative, teaching, etc.).\n"
        f"Role/Interest: {candidate.target_role or 'Not specified'}\n"
        f"Education Level: {candidate.education_level}\n"
        f"Skills: {skills_str}\n\n"
        f"Valid Remotive categories: {REMOTIVE_CATEGORY_SLUGS}\n"
        "Return 5-8 broad-to-specific lowercase search keywords (including common job title synonyms) "
        "and 1-2 best matching Remotive categories (use 'all-others' if outside tech/business)."
    )

    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=CollectionPlan,
            temperature=0.0,
        ),
    )
    plan = CollectionPlan.model_validate_json(response.text)
    valid_cats = [c for c in plan.remotive_categories if c in REMOTIVE_CATEGORY_SLUGS]
    return CollectionPlan(
        search_keywords=[kw.strip().lower() for kw in plan.search_keywords if kw.strip()],
        remotive_categories=valid_cats or ["all-others"],
    )


BUILTIN_PUBLIC_SOURCES = {"remotive", "arbeitnow", "themuse", "remoteok"}


def collect_opportunities_for_candidate(
    candidate: CandidateProfile,
    sources: Optional[list[BaseOpportunitySource]] = None,
    limit_per_source: int = 3,
    store: Optional[OpportunityVectorStore] = None,
    client: Optional[genai.Client] = None,
    embed_fn: Optional[Callable[[str], list[float]]] = None,
    use_llm_planner: bool = True,
    owner_user_id: Optional[str] = None,
) -> CollectionReport:
    """
    End-to-end profile-driven collector:
    1. Expands candidate profile into domain search keywords (any profession).
    2. Fetches relevant raw posts across external sources with fault isolation.
    3. Deduplicates URLs, runs guardrail checks + Gemini extraction, and persists to vector store.
    """
    active_sources = sources if sources is not None else [RemotiveSource(), ArbeitnowSource()]
    active_store = store if store is not None else default_vector_store
    if client is None:
        client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
    active_embed_fn = embed_fn if embed_fn is not None else (
        lambda text: get_embedding(text, client=client)
    )

    plan = plan_collection_for_candidate(
        candidate=candidate,
        client=client,
        use_llm_planner=use_llm_planner,
    )

    report = CollectionReport(
        candidate_name=candidate.name,
        search_keywords_used=plan.search_keywords,
    )

    raw_posts: list[RawOpportunityPost] = []
    seen_urls: set[str] = set()

    for source in active_sources:
        try:
            fetched = source.fetch_posts(
                limit=limit_per_source,
                search_terms=plan.search_keywords,
                categories=plan.remotive_categories,
            )
            for post in fetched:
                if post.source_url and post.source_url in seen_urls:
                    continue
                if post.source_url:
                    seen_urls.add(post.source_url)
                raw_posts.append(post)
        except Exception as exc:
            report.source_errors.append(f"{source.name}: {exc}")

    report.fetched_count = len(raw_posts)

    for post in raw_posts:
        try:
            opp = extract_opportunity_from_text(
                post.raw_text,
                client=client,
                source_name=post.source_name or "collector",
                source_url=post.source_url or None,
                external_id=post.external_id,
                published_at=post.published_at,
            )
            report.extracted_count += 1

            was_indexed = active_store.upsert(
                opp,
                active_embed_fn,
                owner_user_id=owner_user_id,
            )
            if was_indexed:
                report.indexed_count += 1
            else:
                report.skipped_existing += 1
            report.collected_opportunities.append(opp)
        except GuardrailViolation:
            report.blocked_count += 1
        except Exception:
            report.failed_count += 1

    return report