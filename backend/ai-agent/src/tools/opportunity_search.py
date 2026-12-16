import hashlib
import logging
import os
from pathlib import Path
import threading
import time
from typing import Callable, Optional

logger = logging.getLogger(__name__)
from dotenv import load_dotenv
from google import genai

from src.schemas.opportunity import OpportunitySchema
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

# Kept empty in production so only live collected or URL/text-analyzed
# opportunities stored in the persistent index are ever surfaced.
OPPORTUNITY_CATALOG: list[OpportunitySchema] = []

# Shared persistent vector store for the AI Agent service
default_vector_store = OpportunityVectorStore()

_EMBEDDING_CACHE_LOCK = threading.Lock()
_EMBEDDING_CACHE: dict[str, tuple[float, list[float]]] = {}
_EMBEDDING_CACHE_TTL_SECONDS = 900.0
_EMBEDDING_CACHE_MAX_ENTRIES = 256


def clear_embedding_cache() -> None:
    """Clears the in-memory embedding cache (useful in tests)."""
    with _EMBEDDING_CACHE_LOCK:
        _EMBEDDING_CACHE.clear()


def get_embedding(text: str, client: Optional[genai.Client] = None) -> list[float]:
    """
    Generates a dense vector for input text using the configured Gemini embedding model.
    Caches default-client embeddings briefly in memory to avoid duplicate spend on identical queries.
    """
    cache_key: Optional[str] = None
    if client is None:
        model_name = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001").strip() or "gemini-embedding-001"
        digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
        cache_key = f"{model_name}:{digest}"
        now = time.monotonic()
        with _EMBEDDING_CACHE_LOCK:
            cached = _EMBEDDING_CACHE.get(cache_key)
            if cached is not None and cached[0] > now:
                return list(cached[1])

    from src.services.gemini_client import embed_content_with_retry, get_gemini_client

    active_client = get_gemini_client(client)
    response = embed_content_with_retry(
        active_client,
        contents=text,
    )
    vector = list(response.embeddings[0].values)

    if cache_key is not None:
        now = time.monotonic()
        with _EMBEDDING_CACHE_LOCK:
            if len(_EMBEDDING_CACHE) >= _EMBEDDING_CACHE_MAX_ENTRIES:
                expired = [k for k, (exp, _) in _EMBEDDING_CACHE.items() if exp <= now]
                for k in expired:
                    _EMBEDDING_CACHE.pop(k, None)
                if len(_EMBEDDING_CACHE) >= _EMBEDDING_CACHE_MAX_ENTRIES:
                    _EMBEDDING_CACHE.pop(next(iter(_EMBEDDING_CACHE)), None)
            _EMBEDDING_CACHE[cache_key] = (now + _EMBEDDING_CACHE_TTL_SECONDS, vector)

    return vector


def ensure_catalog_indexed(
    store: Optional[OpportunityVectorStore] = None,
    catalog: Optional[list[OpportunitySchema]] = None,
    embed_fn: Optional[Callable[[str], list[float]]] = None,
    client: Optional[genai.Client] = None,
) -> dict[str, int]:
    """
    Idempotently indexes an explicitly supplied catalog list into the persistent vector store.
    When `catalog` is omitted, no static mock opportunities are injected.
    """
    active_store = store if store is not None else default_vector_store
    target_catalog = catalog if catalog is not None else []
    if not target_catalog:
        return {"indexed": 0, "skipped": 0}
    active_embed_fn = embed_fn if embed_fn is not None else (
        lambda text: get_embedding(text, client=client)
    )
    return active_store.upsert_many(target_catalog, active_embed_fn)


def _format_matches(
    scored_opportunities: list[tuple[float, OpportunitySchema]],
) -> list[dict]:
    formatted: list[dict] = []
    for score, opp in scored_opportunities:
        payload = opp.model_dump(mode="json")
        payload["relevance_score"] = round(score, 4)
        formatted.append(payload)
    return formatted


def search_opportunities_internal(
    query: str,
    top_k: int = 3,
    remote_only: bool = False,
    opportunity_type: Optional[str] = None,
    client: Optional[genai.Client] = None,
    catalog: Optional[list[OpportunitySchema]] = None,
    store: Optional[OpportunityVectorStore] = None,
    user_id: Optional[str] = None,
) -> dict:
    """
    Searches indexed opportunities (collected from live feeds or analyzed via URL/text).
    Supports dependency injection (`catalog` / `store` / `client`) for unit tests
    and per-user ownership filtering via `user_id`.
    """
    if not query.strip():
        return {
            "query": query,
            "total_matches": 0,
            "results": [],
            "message": "Query string is empty.",
        }

    try:
        # Isolated in-memory catalog path for unit tests when no store is passed
        if catalog is not None and store is None:
            query_vector = get_embedding(query, client=client)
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
            if catalog is not None:
                ensure_catalog_indexed(
                    store=active_store,
                    catalog=catalog,
                    client=client,
                )

            if active_store.count(user_id=user_id) == 0:
                return {
                    "query": query,
                    "total_matches": 0,
                    "results": [],
                    "message": "No collected or analyzed opportunities indexed yet. Refresh feeds or analyze a job link/post first.",
                }

            query_vector = get_embedding(query, client=client)
            top_matches = active_store.search(
                query_vector=query_vector,
                top_k=top_k,
                remote_only=remote_only,
                opportunity_type=opportunity_type,
                user_id=user_id,
            )
            formatted_results = _format_matches(top_matches)

        return {
            "query": query,
            "total_matches": len(formatted_results),
            "results": formatted_results,
        }

    except Exception as e:
        logger.warning("Opportunity search failed for query=%r: %s", query, e, exc_info=True)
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
