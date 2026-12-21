from concurrent.futures import ThreadPoolExecutor, as_completed
import logging
import os
from pathlib import Path
import threading
import time
from typing import Callable, Iterator, Optional
import uuid

logger = logging.getLogger(__name__)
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
from src.services.gemini_client import generate_content_with_retry, get_gemini_client
from src.schemas.discovery import OpportunityRecommendation
from src.schemas.opportunity import OpportunitySchema
from src.schemas.profile import CandidateProfile
from src.schemas.stream import (
    DoneEvent,
    ProgressEvent,
    ResultEvent,
    SourceEvent,
    StartEvent,
    StepEvent,
    StreamEvent,
)
from src.services.eligibility_engine import (
    compute_opportunity_fit,
    evaluate_eligibility,
    extract_skill_summary,
)
from src.services.extractor import extract_opportunity_from_text
from src.tools.deadline_checker import verify_deadline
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

BUILTIN_PUBLIC_SOURCES = {
    "remotive",
    "arbeitnow",
    "themuse",
    "remoteok",
    "himalayas",
    "jobicy",
    "workingnomads",
    "weworkremotely",
    "hnjobs",
}


_PLAN_CACHE_TTL_SECONDS = 1800.0
_PLAN_CACHE_LOCK = threading.Lock()
_PLAN_CACHE: dict[tuple[str, tuple[str, ...], str, str, str], tuple[float, "CollectionPlan"]] = {}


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
    Caches recent plans per normalized profile for 30 minutes to skip redundant LLM calls.
    Falls back to deterministic term extraction when use_llm_planner is False.
    """
    if not use_llm_planner:
        return CollectionPlan(
            search_keywords=build_search_terms(candidate),
            remotive_categories=infer_remotive_categories(candidate),
        )

    cache_key = (
        (candidate.target_role or "").strip().lower(),
        tuple(sorted(s.strip().lower() for s in candidate.skills if s.strip())),
        (candidate.education_level or "").strip().lower(),
        (candidate.location or "").strip().lower(),
        (candidate.cv_summary or "").strip()[:120].lower(),
    )
    now = time.monotonic()
    with _PLAN_CACHE_LOCK:
        cached = _PLAN_CACHE.get(cache_key)
        if cached is not None and (now - cached[0]) < _PLAN_CACHE_TTL_SECONDS:
            return cached[1]

    client = get_gemini_client(client)

    skills_str = ", ".join(candidate.skills) if candidate.skills else "None listed"
    cv_excerpt = (candidate.cv_summary or "").strip()[:600]
    cv_line = f"CV Excerpt: {cv_excerpt}\n" if cv_excerpt else ""
    prompt = (
        "Generate job search keywords and matching category slugs for this person.\n"
        "They can be in ANY profession (engineering, healthcare, finance, trades, creative, teaching, etc.).\n"
        f"Role/Interest: {candidate.target_role or 'Not specified'}\n"
        f"Education Level: {candidate.education_level}\n"
        f"Skills: {skills_str}\n"
        f"{cv_line}\n"
        f"Valid Remotive categories: {REMOTIVE_CATEGORY_SLUGS}\n"
        "Return 5-8 broad-to-specific lowercase search keywords (including common job title synonyms) "
        "and 1-2 best matching Remotive categories (use 'all-others' if outside tech/business)."
    )

    try:
        response = generate_content_with_retry(
            client,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=CollectionPlan,
                temperature=0.0,
            ),
        )
        plan = CollectionPlan.model_validate_json(response.text)
        valid_cats = [c for c in plan.remotive_categories if c in REMOTIVE_CATEGORY_SLUGS]
        result = CollectionPlan(
            search_keywords=[kw.strip().lower() for kw in plan.search_keywords if kw.strip()],
            remotive_categories=valid_cats or ["all-others"],
        )
        with _PLAN_CACHE_LOCK:
            _PLAN_CACHE[cache_key] = (time.monotonic(), result)
        return result
    except Exception:
        return CollectionPlan(
            search_keywords=build_search_terms(candidate),
            remotive_categories=infer_remotive_categories(candidate),
        )


def _score_collected_opportunity(
    opp: OpportunitySchema,
    candidate: CandidateProfile,
    store: OpportunityVectorStore,
    owner_user_id: Optional[str],
) -> OpportunityRecommendation:
    """Evaluates deterministic Tier-1/2/3 eligibility and fit for a newly collected role."""
    peers: list[OpportunitySchema] = []
    if opp.fingerprint_key:
        peers = store.find_by_fingerprint(opp.fingerprint_key, user_id=owner_user_id)

    report = evaluate_eligibility(candidate, opp, peer_opportunities=peers)
    fit = compute_opportunity_fit(candidate, opp, semantic_similarity=0.65)
    deadline_res = verify_deadline(opp.deadline)
    matched, missing = extract_skill_summary(report)

    return OpportunityRecommendation(
        opportunity_id=opp.opportunity_id,
        external_id=opp.external_id,
        title=opp.title,
        organization=opp.organization,
        opportunity_type=opp.opportunity_type.value,
        is_remote=opp.is_remote,
        location=opp.location,
        mandatory_skills=list(opp.mandatory_skills),
        preferred_skills=list(opp.preferred_skills),
        target_graduation_years=list(opp.target_graduation_years),
        source_url=opp.source_url,
        source_name=opp.source_name,
        description_summary=opp.description_summary,
        relevance_score=fit.score,
        deadline=opp.deadline,
        deadline_status=deadline_res["status"],
        days_remaining=deadline_res["days_remaining"],
        is_eligible=(report.outcome == "ELIGIBLE"),
        matched_skills=matched,
        missing_skills=missing,
        reasoning=report.summary,
        eligibility=report,
        fit=fit,
    )


def iter_collect_opportunities_for_candidate(
    candidate: CandidateProfile,
    sources: Optional[list[BaseOpportunitySource]] = None,
    limit_per_source: int = 3,
    store: Optional[OpportunityVectorStore] = None,
    client: Optional[genai.Client] = None,
    embed_fn: Optional[Callable[[str], list[float]]] = None,
    use_llm_planner: bool = True,
    owner_user_id: Optional[str] = None,
    cancel_event: Optional[threading.Event] = None,
    emit_recommendations: bool = True,
) -> Iterator[StreamEvent]:
    """
    Shared streaming collection core used by both `/api/v1/collect` and `/api/v1/collect/stream`.
    Emits planning, per-source status, extraction progress, live eligible/fit opportunity
    results, and the final `CollectionReport` while respecting cooperative cancellation.
    """
    active_sources = sources if sources is not None else [RemotiveSource(), ArbeitnowSource()]
    active_store = store if store is not None else default_vector_store
    client = get_gemini_client(client)
    active_embed_fn = embed_fn if embed_fn is not None else (
        lambda text: get_embedding(text, client=client)
    )
    is_cancelled = lambda: cancel_event is not None and cancel_event.is_set()

    run_id = f"collect_{uuid.uuid4().hex[:12]}"
    run_started = time.perf_counter()
    yield StartEvent(runId=run_id)

    # Step 1: Profile read
    p_start = time.perf_counter()
    yield StepEvent(id="profile", label="Reading your profile", status="running")
    yield StepEvent(
        id="profile",
        label="Reading your profile",
        status="done",
        detail=candidate.target_role or candidate.name,
        durationMs=max(1, int((time.perf_counter() - p_start) * 1000)),
    )
    if is_cancelled():
        return

    # Step 2: Plan keywords
    kw_start = time.perf_counter()
    yield StepEvent(id="keywords", label="Choosing search keywords", status="running")
    plan = plan_collection_for_candidate(
        candidate=candidate,
        client=client,
        use_llm_planner=use_llm_planner,
    )
    yield StepEvent(
        id="keywords",
        label="Choosing search keywords",
        status="done",
        detail=", ".join(plan.search_keywords[:6]) if plan.search_keywords else None,
        durationMs=max(1, int((time.perf_counter() - kw_start) * 1000)),
    )

    report = CollectionReport(
        candidate_name=candidate.name,
        search_keywords_used=plan.search_keywords,
    )
    if is_cancelled():
        return

    # Step 3: Fetch across external sources with fault isolation
    src_start = time.perf_counter()
    yield StepEvent(
        id="sources",
        label=f"Searching {len(active_sources)} {'source' if len(active_sources) == 1 else 'sources'}",
        status="running",
    )

    raw_posts: list[RawOpportunityPost] = []
    seen_urls: set[str] = set()

    def _fetch_one_source(
        source: BaseOpportunitySource,
        terms: list[str],
        cats: list[str],
    ):
        return source.fetch_posts(
            limit=limit_per_source,
            search_terms=terms,
            categories=cats,
        )

    def _run_source_pass(terms: list[str], cats: list[str], emit_source_events: bool):
        if len(active_sources) <= 1:
            for source in active_sources:
                if is_cancelled():
                    return False
                try:
                    fetched = _fetch_one_source(source, terms, cats)
                    for post in fetched:
                        if post.source_url and post.source_url in seen_urls:
                            continue
                        if post.source_url:
                            seen_urls.add(post.source_url)
                        raw_posts.append(post)
                    if emit_source_events:
                        yield SourceEvent(name=source.name, fetched=len(fetched))
                except Exception as exc:
                    if emit_source_events:
                        report.source_errors.append(f"{source.name}: {exc}")
                        yield SourceEvent(name=source.name, fetched=0, error=str(exc))
        else:
            pool = ThreadPoolExecutor(max_workers=min(8, len(active_sources)))
            try:
                future_map = {
                    pool.submit(_fetch_one_source, source, terms, cats): source
                    for source in active_sources
                }
                try:
                    for future in as_completed(future_map, timeout=12.0):
                        source = future_map[future]
                        if is_cancelled():
                            return False
                        try:
                            fetched = future.result()
                            for post in fetched:
                                if post.source_url and post.source_url in seen_urls:
                                    continue
                                if post.source_url:
                                    seen_urls.add(post.source_url)
                                raw_posts.append(post)
                            if emit_source_events:
                                yield SourceEvent(name=source.name, fetched=len(fetched))
                        except Exception as exc:
                            if emit_source_events:
                                report.source_errors.append(f"{source.name}: {exc}")
                                yield SourceEvent(name=source.name, fetched=0, error=str(exc))
                except TimeoutError:
                    for future, source in future_map.items():
                        if not future.done() and emit_source_events:
                            report.source_errors.append(f"{source.name}: timed out")
                            yield SourceEvent(name=source.name, fetched=0, error="timed out")
            finally:
                pool.shutdown(wait=False, cancel_futures=True)
        return True

    completed_pass = yield from _run_source_pass(
        plan.search_keywords,
        plan.remotive_categories,
        emit_source_events=True,
    )
    if not completed_pass or is_cancelled():
        yield StepEvent(
            id="sources",
            label="Search cancelled",
            status="error",
            detail=f"{len(raw_posts)} found before cancellation",
            durationMs=max(1, int((time.perf_counter() - src_start) * 1000)),
        )
        yield DoneEvent(summary=report.model_dump(mode="json"))
        return

    broadened_fallback = False
    if not raw_posts and plan.search_keywords:
        broadened_fallback = True
        completed_fallback = yield from _run_source_pass(
            [],
            [],
            emit_source_events=True,
        )
        if not completed_fallback or is_cancelled():
            yield StepEvent(
                id="sources",
                label="Search cancelled",
                status="error",
                detail=f"{len(raw_posts)} found before cancellation",
                durationMs=max(1, int((time.perf_counter() - src_start) * 1000)),
            )
            yield DoneEvent(summary=report.model_dump(mode="json"))
            return

    report.fetched_count = len(raw_posts)
    detail_msg = (
        f"{len(raw_posts)} recent postings found (broadened from 0 exact keyword matches)"
        if broadened_fallback and raw_posts
        else f"{len(raw_posts)} candidate postings found"
    )
    yield StepEvent(
        id="sources",
        label=f"Searched {len(active_sources)} {'source' if len(active_sources) == 1 else 'sources'}",
        status="done",
        detail=detail_msg,
        durationMs=max(1, int((time.perf_counter() - src_start) * 1000)),
    )

    # Step 4: Extract, guardrail-check, index, and assess each posting
    total_posts = len(raw_posts)
    ext_start = time.perf_counter()
    yield StepEvent(
        id="extract",
        label=f"Reading & checking {total_posts} postings" if total_posts else "No new postings to read",
        status="running",
    )

    unseen_posts: list[RawOpportunityPost] = []
    done_count = 0
    batch_fn = getattr(active_store, "existing_source_external_ids", None)
    existing_pairs = (
        batch_fn(
            [(p.source_name or "collector", p.external_id) for p in raw_posts],
            user_id=owner_user_id,
        )
        if callable(batch_fn)
        else set()
    )
    for post in raw_posts:
        if is_cancelled():
            yield StepEvent(
                id="extract",
                label="Extraction cancelled",
                status="error",
                detail=f"{report.extracted_count} of {total_posts} processed",
                durationMs=max(1, int((time.perf_counter() - ext_start) * 1000)),
            )
            yield DoneEvent(summary=report.model_dump(mode="json"))
            return
        src_key = (post.source_name or "collector").strip()
        ext_key = (post.external_id or "").strip()
        already_exists = (
            (src_key, ext_key) in existing_pairs
            if callable(batch_fn)
            else active_store.has_source_external_id(
                src_key,
                post.external_id,
                user_id=owner_user_id,
            )
        )
        if already_exists:
            report.skipped_existing += 1
            done_count += 1
            yield ProgressEvent(done=done_count, total=total_posts, stage="checked")
        else:
            unseen_posts.append(post)

    def _process_post(post: RawOpportunityPost) -> Optional[tuple[OpportunitySchema, bool, Optional[OpportunityRecommendation]]]:
        if is_cancelled() or (time.perf_counter() - run_started) > 40.0:
            return None
        opp = extract_opportunity_from_text(
            post.raw_text,
            client=client,
            source_name=post.source_name or "collector",
            source_url=post.source_url or None,
            external_id=post.external_id,
            published_at=post.published_at,
        )
        was_indexed = active_store.upsert(
            opp,
            active_embed_fn,
            owner_user_id=owner_user_id,
        )
        rec = (
            _score_collected_opportunity(
                opp=opp,
                candidate=candidate,
                store=active_store,
                owner_user_id=owner_user_id,
            )
            if emit_recommendations
            else None
        )
        return opp, was_indexed, rec

    if unseen_posts:
        # Cap per-run extractions so live SSE collection finishes well within serverless timeouts
        unseen_posts = unseen_posts[:8]
        extract_pool = ThreadPoolExecutor(max_workers=min(4, len(unseen_posts)))
        try:
            future_map = {
                extract_pool.submit(_process_post, post): post
                for post in unseen_posts
            }
            remaining_budget = max(1.0, 42.0 - (time.perf_counter() - run_started))
            try:
                for future in as_completed(future_map, timeout=remaining_budget):
                    post = future_map[future]
                    if is_cancelled():
                        yield StepEvent(
                            id="extract",
                            label="Extraction cancelled",
                            status="error",
                            detail=f"{report.extracted_count} of {total_posts} processed",
                            durationMs=max(1, int((time.perf_counter() - ext_start) * 1000)),
                        )
                        yield DoneEvent(summary=report.model_dump(mode="json"))
                        return
                    done_count += 1
                    try:
                        processed = future.result()
                        if processed is None:
                            continue
                        opp, was_indexed, rec = processed
                        report.extracted_count += 1
                        if was_indexed:
                            report.indexed_count += 1
                        else:
                            report.skipped_existing += 1
                        report.collected_opportunities.append(opp)
                        if rec is not None:
                            yield ResultEvent(kind="opportunity", data=rec)
                    except GuardrailViolation as gv:
                        logger.info("Collection blocked post (%s): %s", post.source_url, gv)
                        report.blocked_count += 1
                    except Exception as exc:
                        logger.warning("Collection failed for post (%s): %s", post.source_url, exc, exc_info=True)
                        report.failed_count += 1

                    yield ProgressEvent(done=done_count, total=total_posts, stage="checked")
            except TimeoutError:
                logger.info("Collection extraction reached 42s time budget; returning %d indexed items.", report.indexed_count)
        finally:
            extract_pool.shutdown(wait=False, cancel_futures=True)

    yield StepEvent(
        id="extract",
        label=f"Checked {report.extracted_count} of {total_posts} postings" if total_posts else "No new postings to check",
        status="done",
        detail=f"{report.indexed_count} new, {report.skipped_existing} existing",
        durationMs=max(1, int((time.perf_counter() - ext_start) * 1000)),
    )

    yield DoneEvent(summary=report.model_dump(mode="json"))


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
    Non-streaming collection helper backed by `iter_collect_opportunities_for_candidate`.
    Preserves exact `CollectionReport` return contract and counters.
    """
    final_report: Optional[CollectionReport] = None
    for event in iter_collect_opportunities_for_candidate(
        candidate=candidate,
        sources=sources,
        limit_per_source=limit_per_source,
        store=store,
        client=client,
        embed_fn=embed_fn,
        use_llm_planner=use_llm_planner,
        owner_user_id=owner_user_id,
        emit_recommendations=False,
    ):
        if isinstance(event, DoneEvent) and event.summary is not None:
            final_report = CollectionReport.model_validate(event.summary)

    return final_report or CollectionReport(candidate_name=candidate.name)
