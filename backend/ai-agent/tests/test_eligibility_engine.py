from datetime import datetime, timedelta, timezone
import pytest

from src.collectors.sources import (
    ArbeitnowSource,
    RemoteOkSource,
    RemotiveSource,
    RssFeedSource,
    TheMuseSource,
)
from src.guardrails.safety import GuardrailViolation
import src.main as main_module
from src.schemas.opportunity import (
    ExtractedRequirement,
    OpportunitySchema,
    OpportunityType,
    compute_canonical_opportunity_id,
    compute_legacy_id,
)
from src.schemas.profile import (
    CandidateProfile,
    ProfileFieldMetadata,
    WorkAuthorizationRecord,
)
from src.services.eligibility_engine import (
    ENGINE_VERSION,
    compute_opportunity_fit,
    evaluate_eligibility,
)
from src.services.extractor import finalize_extracted_opportunity
from src.vectorstore.opportunity_store import OpportunityVectorStore


def _base_candidate(**overrides) -> CandidateProfile:
    now_iso = datetime.now(timezone.utc).isoformat()
    defaults = dict(
        name="Selam",
        graduation_year=2027,
        education_level="Undergraduate",
        target_role="Backend Software Intern",
        location="United States",
        skills=["Python", "SQL", "FastAPI"],
        experience_years=1.0,
        work_authorizations=[
            WorkAuthorizationRecord(
                region="United States",
                authorization_type="citizen_or_pr",
                requires_sponsorship=False,
                verification_status="user_provided",
                updated_at=now_iso,
            )
        ],
        languages=["English"],
        certifications=[],
        field_metadata={
            "graduation_year": ProfileFieldMetadata(verification_status="user_provided", updated_at=now_iso),
            "education_level": ProfileFieldMetadata(verification_status="user_provided", updated_at=now_iso),
            "skills": ProfileFieldMetadata(verification_status="user_provided", updated_at=now_iso),
            "location": ProfileFieldMetadata(verification_status="user_provided", updated_at=now_iso),
            "experience_years": ProfileFieldMetadata(verification_status="user_provided", updated_at=now_iso),
            "work_authorizations": ProfileFieldMetadata(verification_status="user_provided", updated_at=now_iso),
            "languages": ProfileFieldMetadata(verification_status="user_provided", updated_at=now_iso),
        },
        profile_updated_at=now_iso,
    )
    defaults.update(overrides)
    return CandidateProfile(**defaults)


def _base_v2_opp(**overrides) -> OpportunitySchema:
    defaults = dict(
        title="Backend Engineering Intern",
        organization="Acme Cloud",
        opportunity_type=OpportunityType.INTERNSHIP,
        deadline="2030-12-31",
        is_remote=True,
        location="Remote",
        mandatory_skills=["Python", "SQL"],
        preferred_skills=[],
        target_graduation_years=[2027, 2028],
        schema_version=2,
        source_name="remotive",
        external_id="rem-101",
    )
    defaults.update(overrides)
    return OpportunitySchema(**defaults)


def test_1_eligible_all_tier1_and_tier2_satisfied():
    cand = _base_candidate()
    opp = _base_v2_opp(preferred_skills=["Redis"])
    report = evaluate_eligibility(cand, opp, reference_now=datetime(2026, 12, 5, tzinfo=timezone.utc))

    assert report.outcome == "ELIGIBLE"
    assert report.assessment_completeness == "complete_structured"
    assert report.engine_version == ENGINE_VERSION
    assert report.schema_version == 2
    assert report.blocking_reasons == []


def test_2_no_deadline_is_not_rejection():
    cand = _base_candidate()
    opp = _base_v2_opp(deadline=None)
    report = evaluate_eligibility(cand, opp)

    assert report.outcome == "ELIGIBLE"
    dl_check = next(c for c in report.tier1_checks if c.category == "deadline")
    assert dl_check.status == "MATCHED"
    assert "no closing deadline" in dl_check.reason.lower()


def test_3_expired_deadline_is_hard_not_eligible():
    cand = _base_candidate()
    opp = _base_v2_opp(deadline="2020-01-01")
    report = evaluate_eligibility(cand, opp, reference_now=datetime(2026, 12, 5, tzinfo=timezone.utc))

    assert report.outcome == "NOT_ELIGIBLE"
    assert any("expired" in reason.lower() for reason in report.blocking_reasons)


def test_4_missing_preferred_skills_never_disqualifies_and_feeds_fit():
    cand = _base_candidate(skills=["Python", "SQL"])
    opp = _base_v2_opp(preferred_skills=["Kubernetes", "Rust", "GraphQL"])

    report = evaluate_eligibility(cand, opp)
    fit = compute_opportunity_fit(cand, opp, semantic_similarity=0.8)

    assert report.outcome == "ELIGIBLE"
    assert all(c.tier == "tier3_preferred" and c.status == "MISSING" for c in report.tier3_checks)
    assert fit.components.mandatory_skill_coverage == 1.0
    assert fit.components.preferred_skill_coverage == 0.0
    assert "alignment index only" in fit.explanation.lower()


def test_5_work_auth_never_inferred_from_location():
    # Candidate is physically located in United States, but has NO work_authorizations declared
    cand = _base_candidate(location="United States", work_authorizations=[])
    opp = _base_v2_opp(
        eligible_countries=["United States"],
        work_authorization_required="US work authorization required",
        sponsorship_offered=False,
    )
    report = evaluate_eligibility(cand, opp)

    assert report.outcome == "POTENTIALLY_ELIGIBLE"
    auth_check = next(c for c in report.tier1_checks if c.category == "work_authorization")
    assert auth_check.status == "NEEDS_CONFIRMATION"
    assert "never inferred from location" in auth_check.reason.lower() or "never infer" in auth_check.reason.lower()


def test_6_work_auth_sponsorship_and_region_modeling():
    opp = _base_v2_opp(
        eligible_countries=["United States"],
        work_authorization_required="US work authorization",
        sponsorship_offered=False,
    )

    # Requires sponsorship when sponsorship_offered=False -> NOT_ELIGIBLE
    cand_needs_sponsor = _base_candidate(
        work_authorizations=[
            WorkAuthorizationRecord(
                region="United States",
                authorization_type="student_visa_work",
                requires_sponsorship=True,
                verification_status="user_provided",
            )
        ]
    )
    rep_fail = evaluate_eligibility(cand_needs_sponsor, opp)
    assert rep_fail.outcome == "NOT_ELIGIBLE"

    # Wrong country work authorization -> NEEDS_CONFIRMATION (POTENTIALLY_ELIGIBLE)
    cand_wrong_region = _base_candidate(
        work_authorizations=[
            WorkAuthorizationRecord(
                region="Canada",
                authorization_type="citizen_or_pr",
                requires_sponsorship=False,
                verification_status="user_provided",
            )
        ]
    )
    rep_uncertain = evaluate_eligibility(cand_wrong_region, opp)
    assert rep_uncertain.outcome == "POTENTIALLY_ELIGIBLE"


def test_7_graduation_year_min_max_bounds():
    cand = _base_candidate(graduation_year=2029)
    opp = _base_v2_opp(target_graduation_years=[], min_graduation_year=2026, max_graduation_year=2028)

    report = evaluate_eligibility(cand, opp)
    assert report.outcome == "NOT_ELIGIBLE"


def test_8_strict_outcome_precedence_matrix():
    cand = _base_candidate(work_authorizations=[])  # creates NEEDS_CONFIRMATION

    # (a) Confirmed blocker (expired) + uncertainty (work_auth missing) + extraction_failed -> MUST stay NOT_ELIGIBLE
    opp_fail_and_error = _base_v2_opp(
        deadline="2020-01-01",
        work_authorization_required="US work authorization",
        extraction_failed=True,
    )
    rep_a = evaluate_eligibility(cand, opp_fail_and_error, reference_now=datetime(2026, 12, 5, tzinfo=timezone.utc))
    assert rep_a.outcome == "NOT_ELIGIBLE"

    # (b) No confirmed blocker, but extraction_failed=True + uncertainty -> NEEDS_REVIEW
    opp_review = _base_v2_opp(
        deadline="2030-12-31",
        work_authorization_required="US work authorization",
        extraction_failed=True,
    )
    rep_b = evaluate_eligibility(cand, opp_review, reference_now=datetime(2026, 12, 5, tzinfo=timezone.utc))
    assert rep_b.outcome == "NEEDS_REVIEW"

    # (c) No blocker, no extraction error, has uncertainty -> POTENTIALLY_ELIGIBLE
    opp_pot = _base_v2_opp(
        deadline="2030-12-31",
        work_authorization_required="US work authorization",
        extraction_failed=False,
    )
    rep_c = evaluate_eligibility(cand, opp_pot, reference_now=datetime(2026, 12, 5, tzinfo=timezone.utc))
    assert rep_c.outcome == "POTENTIALLY_ELIGIBLE"

    # (d) Satisfied structured criteria -> ELIGIBLE
    cand_full = _base_candidate()
    rep_d = evaluate_eligibility(cand_full, opp_pot, reference_now=datetime(2026, 12, 5, tzinfo=timezone.utc))
    assert rep_d.outcome == "ELIGIBLE"


def test_9_per_field_freshness_isolation():
    now = datetime(2026, 12, 5, tzinfo=timezone.utc)
    recent = (now - timedelta(days=2)).isoformat()
    stale = (now - timedelta(days=300)).isoformat()

    cand = _base_candidate(
        field_metadata={
            "skills": ProfileFieldMetadata(verification_status="verified", updated_at=recent, verified_at=recent),
            "graduation_year": ProfileFieldMetadata(verification_status="user_provided", updated_at=recent),
            "work_authorizations": ProfileFieldMetadata(
                verification_status="user_provided", updated_at=stale, freshness_days=180
            ),
        },
        profile_updated_at=recent,  # Recently saved profile overall, ONLY work_auth is stale!
    )
    opp = _base_v2_opp(work_authorization_required="US work authorization")

    report = evaluate_eligibility(cand, opp, reference_now=now)
    assert report.outcome == "POTENTIALLY_ELIGIBLE"
    auth_check = next(c for c in report.tier1_checks if c.category == "work_authorization")
    assert auth_check.profile_state == "outdated"
    skill_checks = [c for c in report.tier2_checks if c.category == "skill"]
    assert all(c.profile_state == "verified" for c in skill_checks)


def test_10_high_fit_ineligible_and_moderate_fit_eligible():
    cand = _base_candidate(graduation_year=2023, skills=["Python", "SQL", "FastAPI", "Docker"])
    opp_high_fit_ineligible = _base_v2_opp(
        mandatory_skills=["Python", "SQL", "FastAPI"],
        preferred_skills=["Docker"],
        target_graduation_years=[2027],
    )
    rep_inelig = evaluate_eligibility(cand, opp_high_fit_ineligible)
    fit_high = compute_opportunity_fit(cand, opp_high_fit_ineligible, semantic_similarity=0.95)
    assert rep_inelig.outcome == "NOT_ELIGIBLE"
    assert fit_high.score >= 0.85

    opp_mod_fit_elig = _base_v2_opp(
        mandatory_skills=["Python"],
        preferred_skills=["Go", "Rust", "GraphQL"],
        target_graduation_years=[2023],
    )
    rep_elig = evaluate_eligibility(cand, opp_mod_fit_elig)
    fit_mod = compute_opportunity_fit(cand, opp_mod_fit_elig, semantic_similarity=0.4)
    assert rep_elig.outcome == "ELIGIBLE"
    assert fit_mod.score < fit_high.score


def test_11_legacy_v1_distinguished_from_structured_v2():
    cand = _base_candidate()
    legacy_opp = OpportunitySchema(
        title="Legacy Backend Role",
        organization="LegacyCo",
        opportunity_type=OpportunityType.JOB,
        deadline="2030-12-31",
        is_remote=True,
        location="Remote",
        mandatory_skills=["Python"],
        # schema_version defaults to 1 and requirements is empty
    )
    report = evaluate_eligibility(cand, legacy_opp)
    assert report.assessment_completeness == "legacy_minimal"
    assert report.outcome == "POTENTIALLY_ELIGIBLE"
    assert any("legacy" in w.lower() for w in report.completeness_warnings)


def test_12_cross_source_conflict_vs_stale_non_conflict():
    cand = _base_candidate()
    base = _base_v2_opp(
        source_name="remotive",
        external_id="rem-1",
        deadline="2030-12-31",
        published_at="2026-12-01T10:00:00Z",
    )
    conflicting_peer = _base_v2_opp(
        source_name="arbeitnow",
        external_id="arb-1",
        deadline="2030-10-01",  # different mandatory deadline within 10 days -> conflict
        published_at="2026-12-03T10:00:00Z",
    )
    rep_conflict = evaluate_eligibility(cand, base, peer_opportunities=[base, conflicting_peer])
    assert rep_conflict.outcome == "NEEDS_REVIEW"
    assert len(rep_conflict.conflict_warnings) >= 1

    # Stale (>30 days old) peer must NOT declare a conflict
    stale_peer = _base_v2_opp(
        source_name="arbeitnow",
        external_id="arb-old",
        deadline="2025-05-01",
        published_at="2026-08-01T10:00:00Z",
    )
    rep_no_conflict = evaluate_eligibility(cand, base, peer_opportunities=[base, stale_peer])
    assert rep_no_conflict.conflict_warnings == []
    assert rep_no_conflict.outcome == "ELIGIBLE"


def test_13_ungrounded_quotes_and_contradictions_caught():
    raw_opp = _base_v2_opp(
        min_graduation_year=2029,
        max_graduation_year=2026,
        requirements=[
            ExtractedRequirement(
                id="r1",
                text="Must have Top Secret clearance",
                category="other",
                tier="tier1_hard",
                importance="mandatory",
                supporting_quote="Requires US Top Secret clearance",
                confidence="high",
            )
        ],
    )
    validated = finalize_extracted_opportunity(
        raw_opp,
        source_text="Backend Engineering Intern at Acme Cloud. Required: Python, SQL.",
    )
    assert validated.extraction_failed is True
    assert validated.requirements[0].confidence == "low"
    assert any("verbatim" in w.lower() for w in validated.extraction_warnings)


def test_14_vector_store_promotes_legacy_id_and_isolates_sources(tmp_path):
    store = OpportunityVectorStore(db_path=tmp_path / "promo.db")
    dummy_embed = lambda text: [1.0, 0.0, 0.0]

    legacy_opp = OpportunitySchema(
        title="Backend Intern",
        organization="GlobalTech",
        opportunity_type=OpportunityType.INTERNSHIP,
        is_remote=True,
        location="Remote",
        mandatory_skills=["Python"],
    )
    legacy_id = compute_legacy_id("GlobalTech", "Backend Intern")
    assert legacy_opp.opportunity_id == legacy_id
    assert store.upsert(legacy_opp, dummy_embed) is True
    assert store.count() == 1

    # Promote legacy row cleanly when Remotive external_id arrives
    remotive_opp = OpportunitySchema(
        title="Backend Intern",
        organization="GlobalTech",
        opportunity_type=OpportunityType.INTERNSHIP,
        is_remote=True,
        location="Remote",
        mandatory_skills=["Python"],
        source_name="remotive",
        external_id="rem-99",
        schema_version=2,
    )
    assert store.upsert(remotive_opp, dummy_embed) is True
    assert store.count() == 1  # promoted in place, zero duplicate!

    # Second distinct source with same org::title must keep its own row for conflict checking
    arbeitnow_opp = OpportunitySchema(
        title="Backend Intern",
        organization="GlobalTech",
        opportunity_type=OpportunityType.INTERNSHIP,
        is_remote=True,
        location="Remote",
        mandatory_skills=["Python"],
        source_name="arbeitnow",
        external_id="arb-55",
        schema_version=2,
    )
    assert store.upsert(arbeitnow_opp, dummy_embed) is True
    assert store.count() == 2
    peers = store.find_by_fingerprint("globaltech::backend intern")
    assert len(peers) == 2


def test_15_collectors_extract_native_external_ids():
    rem_posts = RemotiveSource().parse_payload(
        {"jobs": [{"id": 4242, "title": "Python Intern", "company_name": "Acme", "url": "https://r.co/4242", "publication_date": "2026-12-01", "description": "<p>Python</p>"}]}
    )
    assert rem_posts[0].external_id == "4242"

    arb_posts = ArbeitnowSource().parse_payload(
        {"data": [{"slug": "arb-python-1", "title": "Python Intern", "company_name": "Acme", "url": "https://a.co/1", "tags": ["Python"], "description": "<p>Python</p>"}]}
    )
    assert arb_posts[0].external_id == "arb-python-1"

    muse_posts = TheMuseSource().parse_payload(
        {"results": [{"id": 9001, "name": "Python Intern", "company": {"name": "Acme"}, "refs": {"landing_page": "https://m.co/9001"}, "contents": "<p>Python</p>"}]}
    )
    assert muse_posts[0].external_id == "9001"

    rok_posts = RemoteOkSource().parse_payload(
        [{"id": "1099", "position": "Python Intern", "company": "Acme", "url": "https://rok.co/1099", "tags": ["python"], "description": "<p>Python</p>"}]
    )
    assert rok_posts[0].external_id == "1099"

    rss_posts = RssFeedSource("https://feed.test/rss").parse_xml(
        "<rss><channel><item><title>Python Intern</title><link>https://f.test/1</link><guid>guid-77</guid><description>Python</description></item></channel></rss>"
    )
    assert rss_posts[0].external_id == "guid-77"


def test_16_fastapi_assess_handler_returns_structured_eligibility_and_fit(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
    cand = _base_candidate(work_authorizations=[])
    opp = _base_v2_opp(work_authorization_required="US work authorization")

    req = main_module.AssessmentRequest(candidate=cand, opportunity=opp)
    result = main_module.assess_candidate(req)
    body = result.model_dump(mode="json")
    assert body["opportunity_id"] == compute_canonical_opportunity_id(
        organization=opp.organization,
        title=opp.title,
        source_name=opp.source_name,
        external_id=opp.external_id,
    )
    assert body["is_eligible"] is False
    assert body["eligibility"]["outcome"] == "POTENTIALLY_ELIGIBLE"
    assert 0.0 <= body["fit"]["score"] <= 1.0
