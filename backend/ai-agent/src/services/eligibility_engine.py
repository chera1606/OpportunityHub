from datetime import date, datetime, timezone
import re
from typing import Optional

from src.schemas.assessment import (
    AssessmentCompleteness,
    CriterionCheck,
    EligibilityOutcome,
    EligibilityReport,
    FitAssessment,
    FitComponentBreakdown,
    FitWeights,
    ProfileFieldState,
)
from src.schemas.opportunity import OpportunitySchema
from src.schemas.profile import CandidateProfile, WorkAuthorizationRecord
from src.services.document_parser import compute_experience_durations
from src.tools.deadline_checker import verify_deadline

ENGINE_VERSION = "eligibility-engine-v1.0"

DEFAULT_FRESHNESS_DAYS: dict[str, int] = {
    "graduation_year": 365,
    "education_level": 365,
    "skills": 180,
    "location": 180,
    "experience_years": 180,
    "work_authorizations": 180,
    "languages": 365,
    "certifications": 365,
}

_COUNTRY_ALIASES: dict[str, str] = {
    "us": "united states",
    "u.s.": "united states",
    "u.s.a.": "united states",
    "usa": "united states",
    "united states": "united states",
    "united states of america": "united states",
    "uk": "united kingdom",
    "u.k.": "united kingdom",
    "united kingdom": "united kingdom",
    "britain": "united kingdom",
    "great britain": "united kingdom",
    "england": "united kingdom",
    "ca": "canada",
    "canada": "canada",
    "de": "germany",
    "germany": "germany",
    "fr": "france",
    "france": "france",
    "nl": "netherlands",
    "netherlands": "netherlands",
    "et": "ethiopia",
    "ethiopia": "ethiopia",
    "ke": "kenya",
    "kenya": "kenya",
    "ng": "nigeria",
    "nigeria": "nigeria",
    "rw": "rwanda",
    "rwanda": "rwanda",
    "gh": "ghana",
    "ghana": "ghana",
    "za": "south africa",
    "south africa": "south africa",
    "eu": "eu",
    "european union": "eu",
    "eea": "eu",
    "europe": "europe",
    "africa": "africa",
    "worldwide": "worldwide",
    "global": "worldwide",
    "anywhere": "worldwide",
    "remote": "worldwide",
}

_REGION_MEMBERS: dict[str, set[str]] = {
    "africa": {"ethiopia", "kenya", "nigeria", "rwanda", "ghana", "south africa"},
    "eu": {"germany", "france", "netherlands"},
    "europe": {"germany", "france", "netherlands", "united kingdom"},
}

_SKILL_SYNONYMS: dict[str, str] = {
    "postgres": "postgresql",
    "postgresql": "postgresql",
    "nodejs": "node.js",
    "node.js": "node.js",
    "node": "node.js",
    "reactjs": "react",
    "react.js": "react",
    "nextjs": "next.js",
    "next.js": "next.js",
    "ts": "typescript",
    "js": "javascript",
    "py": "python",
}

_EDUCATION_GROUPS: dict[str, set[str]] = {
    "undergraduate": {"undergraduate", "bsc", "b.sc", "ba", "bachelor", "bachelors", "bachelor's", "student", "enrolled"},
    "masters": {"master", "masters", "master's", "msc", "m.sc", "ma", "graduate"},
    "phd": {"phd", "ph.d", "doctorate", "doctoral", "graduate"},
    "graduate": {"graduate", "recent graduate", "bsc", "master", "masters", "master's", "phd"},
    "bootcamp": {"bootcamp", "self-taught", "bootcamp / self-taught"},
}


def _norm_skill(skill: str) -> str:
    cleaned = skill.strip().lower()
    return _SKILL_SYNONYMS.get(cleaned, cleaned)


def _norm_region_tokens(text: str) -> set[str]:
    lower = text.strip().lower()
    if not lower:
        return set()
    found: set[str] = set()
    for alias, canonical in _COUNTRY_ALIASES.items():
        pattern = rf"(?<![a-z0-9]){re.escape(alias)}(?![a-z0-9])"
        if re.search(pattern, lower):
            found.add(canonical)
    return found


def _region_matches(candidate_loc: str, allowed_regions: list[str]) -> Optional[bool]:
    """
    Returns True if candidate location clearly satisfies allowed_regions,
    False if clearly incompatible, or None if indeterminate/ambiguous.
    """
    cand_tokens = _norm_region_tokens(candidate_loc)
    if not cand_tokens:
        return None

    allowed_tokens: set[str] = set()
    for reg in allowed_regions:
        allowed_tokens |= _norm_region_tokens(reg)
    if not allowed_tokens:
        return None
    if "worldwide" in allowed_tokens:
        return True

    if cand_tokens & allowed_tokens:
        return True

    for allowed in allowed_tokens:
        members = _REGION_MEMBERS.get(allowed, set())
        if cand_tokens & members:
            return True

    return False


def _parse_iso_datetime(raw: Optional[str]) -> Optional[datetime]:
    if not raw or not raw.strip():
        return None
    cleaned = raw.strip().replace("Z", "+00:00")
    try:
        parsed = datetime.fromisoformat(cleaned)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed
    except ValueError:
        return None


def _get_field_state(
    candidate: CandidateProfile,
    field_name: str,
    has_value: bool,
    reference_now: datetime,
) -> tuple[ProfileFieldState, Optional[int]]:
    """
    Evaluates per-field verification & freshness independently of unrelated fields.
    Returns (ProfileFieldState, age_in_days).
    """
    if not has_value:
        return "missing", None

    meta = candidate.field_metadata.get(field_name)
    threshold_days = (
        meta.freshness_days
        if meta is not None
        else DEFAULT_FRESHNESS_DAYS.get(field_name, 180)
    )
    raw_ts = (
        (meta.verified_at or meta.confirmed_at or meta.updated_at)
        if meta is not None
        else candidate.profile_updated_at
    )
    parsed_ts = _parse_iso_datetime(raw_ts)
    if parsed_ts is not None:
        age_days = max(0, (reference_now - parsed_ts).days)
        if age_days > threshold_days:
            return "outdated", age_days
    else:
        age_days = None

    if meta is not None:
        # Strict safeguard: never treat an attribute as verified without a genuine verified_at timestamp
        if meta.verification_status == "verified" and meta.verified_at:
            return "verified", age_days
        if meta.verification_status == "user_confirmed":
            return "user_confirmed", age_days
        if meta.verification_status == "document_extracted":
            return "document_extracted", age_days
    return "user_provided", age_days


def _find_matching_work_auth(
    records: list[WorkAuthorizationRecord],
    target_region_text: str,
) -> Optional[WorkAuthorizationRecord]:
    target_tokens = _norm_region_tokens(target_region_text)
    for rec in records:
        rec_tokens = _norm_region_tokens(rec.region)
        if rec_tokens & target_tokens:
            return rec
        for tok in target_tokens:
            if rec_tokens & _REGION_MEMBERS.get(tok, set()):
                return rec
        if "worldwide" in rec_tokens:
            return rec
    return None


def _norm_edu_groups(label: str) -> set[str]:
    lower = label.strip().lower()
    matched: set[str] = set()
    for group, keywords in _EDUCATION_GROUPS.items():
        if any(kw in lower for kw in keywords):
            matched.add(group)
    return matched


def _find_quote(opp: OpportunitySchema, categories: set[str], fallback: str = "") -> str:
    for req in opp.requirements:
        if req.category in categories and req.supporting_quote.strip():
            return req.supporting_quote.strip()
    return fallback


def _detect_cross_source_conflicts(
    opp: OpportunitySchema,
    peer_opportunities: list[OpportunitySchema],
    reference_now: datetime,
) -> list[CriterionCheck]:
    """
    Detects genuine cross-source conflicts while avoiding false alarms from
    different positions or clearly stale (>30 days older) duplicate listings.
    """
    conflicts: list[CriterionCheck] = []
    if not peer_opportunities:
        return conflicts

    opp_fp = opp.fingerprint_key or f"{opp.organization.strip().lower()}::{opp.title.strip().lower()}"
    opp_ts = _parse_iso_datetime(opp.published_at or opp.extracted_at)

    for peer in peer_opportunities:
        if peer.opportunity_id == opp.opportunity_id and peer.source_name == opp.source_name:
            continue
        peer_fp = peer.fingerprint_key or f"{peer.organization.strip().lower()}::{peer.title.strip().lower()}"
        if peer_fp != opp_fp or peer.opportunity_type != opp.opportunity_type:
            continue

        # Skip stale cross-source comparisons when timestamps differ by > 30 days
        peer_ts = _parse_iso_datetime(peer.published_at or peer.extracted_at)
        if opp_ts and peer_ts and abs((opp_ts - peer_ts).days) > 30:
            continue

        # Check geographic conflict (e.g. one says US-only while peer says Worldwide or different country)
        if opp.eligible_countries and peer.eligible_countries:
            opp_set = {c for reg in opp.eligible_countries for c in _norm_region_tokens(reg)}
            peer_set = {c for reg in peer.eligible_countries for c in _norm_region_tokens(reg)}
            if opp_set and peer_set and opp_set != peer_set:
                conflicts.append(
                    CriterionCheck(
                        requirement_id="conflict_geography",
                        tier="tier1_hard",
                        category="geography",
                        requirement_text="Eligible countries/regions across sources",
                        importance="mandatory",
                        status="CONFLICT",
                        supporting_quote=f"{opp.source_name or 'Source A'}: {opp.eligible_countries} vs {peer.source_name or 'Source B'}: {peer.eligible_countries}",
                        profile_field="location",
                        profile_state="user_provided",
                        reason=(
                            f"Conflicting geographic eligibility between {opp.source_name or 'primary source'} "
                            f"({', '.join(opp.eligible_countries)}) and {peer.source_name or 'peer source'} "
                            f"({', '.join(peer.eligible_countries)})."
                        ),
                        confidence="high",
                    )
                )

        # Check graduation year window conflict
        if (
            opp.target_graduation_years
            and peer.target_graduation_years
            and set(opp.target_graduation_years) != set(peer.target_graduation_years)
        ):
            conflicts.append(
                CriterionCheck(
                    requirement_id="conflict_grad_year",
                    tier="tier1_hard",
                    category="graduation_year",
                    requirement_text="Eligible graduation years across sources",
                    importance="mandatory",
                    status="CONFLICT",
                    supporting_quote=f"{opp.source_name or 'Source A'}: {opp.target_graduation_years} vs {peer.source_name or 'Source B'}: {peer.target_graduation_years}",
                    profile_field="graduation_year",
                    profile_state="user_provided",
                    reason=(
                        f"Conflicting graduation year criteria between {opp.source_name or 'primary source'} "
                        f"and {peer.source_name or 'peer source'}."
                    ),
                    confidence="high",
                )
            )

        # Check deadline conflict (active vs expired or mismatched dates)
        if opp.deadline and peer.deadline and opp.deadline != peer.deadline:
            conflicts.append(
                CriterionCheck(
                    requirement_id="conflict_deadline",
                    tier="tier1_hard",
                    category="deadline",
                    requirement_text="Application deadline across sources",
                    importance="mandatory",
                    status="CONFLICT",
                    supporting_quote=f"{opp.source_name or 'Source A'}: {opp.deadline} vs {peer.source_name or 'Source B'}: {peer.deadline}",
                    profile_state="verified",
                    reason=f"Sources list conflicting deadlines ({opp.deadline} vs {peer.deadline}).",
                    confidence="medium",
                )
            )

    return conflicts


def compute_opportunity_fit(
    candidate: CandidateProfile,
    opp: OpportunitySchema,
    semantic_similarity: float = 0.5,
    weights: Optional[FitWeights] = None,
) -> FitAssessment:
    """
    Computes an explainable alignment score (0.0 - 1.0) independently of Eligibility.
    Does NOT indicate hiring probability or override deal-breakers.
    """
    w = weights or FitWeights()
    cand_skills_norm = {_norm_skill(s) for s in candidate.skills if s.strip()}

    mandatory_skills = [s for s in opp.mandatory_skills if s.strip()]
    if mandatory_skills:
        matched_mand = sum(1 for s in mandatory_skills if _norm_skill(s) in cand_skills_norm)
        mand_cov = matched_mand / len(mandatory_skills)
    else:
        matched_mand = 0
        mand_cov = 1.0

    preferred_items = list(dict.fromkeys([s for s in opp.preferred_skills if s.strip()]))
    for req in opp.requirements:
        if req.tier == "tier3_preferred" and req.category == "skill" and req.extracted_value:
            if req.extracted_value not in preferred_items:
                preferred_items.append(req.extracted_value)

    if preferred_items:
        matched_pref = sum(1 for s in preferred_items if _norm_skill(s) in cand_skills_norm)
        pref_cov = matched_pref / len(preferred_items)
    else:
        matched_pref = 0
        pref_cov = 1.0

    sem = max(0.0, min(1.0, float(semantic_similarity)))

    role_text = (candidate.target_role or "").strip().lower()
    if role_text:
        role_tokens = {tok for tok in re.split(r"\W+", role_text) if len(tok) >= 3}
        target_haystack = f"{opp.title} {opp.opportunity_type.value}".lower()
        if role_tokens:
            overlap = sum(1 for tok in role_tokens if tok in target_haystack)
            role_align = min(1.0, overlap / len(role_tokens))
        else:
            role_align = 0.5
    else:
        role_align = 0.5

    raw_score = (
        w.mandatory_skills * mand_cov
        + w.preferred_skills * pref_cov
        + w.semantic_similarity * sem
        + w.role_alignment * role_align
    )
    total_w = w.mandatory_skills + w.preferred_skills + w.semantic_similarity + w.role_alignment
    score = round(max(0.0, min(1.0, raw_score / total_w if total_w > 0 else 0.0)), 4)

    if score >= 0.75:
        label = "High Alignment"
    elif score >= 0.45:
        label = "Moderate Alignment"
    else:
        label = "Low Alignment"

    parts = [
        f"Mandatory skills: {matched_mand}/{len(mandatory_skills)}" if mandatory_skills else "No mandatory skills listed",
        f"Preferred skills: {matched_pref}/{len(preferred_items)}" if preferred_items else "No preferred skills listed",
        f"Topic similarity: {sem:.2f}",
    ]

    return FitAssessment(
        score=score,
        label=label,
        components=FitComponentBreakdown(
            mandatory_skill_coverage=round(mand_cov, 4),
            preferred_skill_coverage=round(pref_cov, 4),
            semantic_similarity=round(sem, 4),
            role_alignment=round(role_align, 4),
        ),
        weights=w,
        explanation="; ".join(parts) + ". (Alignment index only — independent of qualification outcome.)",
    )


def evaluate_eligibility(
    candidate: CandidateProfile,
    opp: OpportunitySchema,
    peer_opportunities: Optional[list[OpportunitySchema]] = None,
    reference_now: Optional[datetime] = None,
) -> EligibilityReport:
    """
    Deterministic 3-Tier Eligibility Engine with strict precedence:
      NOT_ELIGIBLE > NEEDS_REVIEW > POTENTIALLY_ELIGIBLE > ELIGIBLE
    """
    now_utc = reference_now if reference_now is not None else datetime.now(timezone.utc)
    if now_utc.tzinfo is None:
        now_utc = now_utc.replace(tzinfo=timezone.utc)
    today_utc: date = now_utc.date()

    tier1: list[CriterionCheck] = []
    tier2: list[CriterionCheck] = []
    tier3: list[CriterionCheck] = []
    completeness_warnings: list[str] = []
    audit_trail: list[str] = []

    is_legacy = opp.schema_version < 2 and not opp.requirements
    if opp.extraction_failed:
        completeness = "partial_extraction"
        completeness_warnings.append("Structured AI extraction failed or returned invalid data.")
    elif is_legacy:
        completeness = "legacy_minimal"
        completeness_warnings.append(
            "Legacy opportunity record (v1) lacks structured Tier-1 constraints (geography, work authorization, seniority). Re-analyze posting for complete assessment."
        )
    elif opp.extraction_warnings or any(r.importance == "uncertain" for r in opp.requirements):
        completeness = "partial_extraction"
        completeness_warnings.extend(opp.extraction_warnings)
    else:
        completeness = "complete_structured"

    # ---- TIER 1: HARD ELIGIBILITY ----
    # 1. Deadline
    dl = verify_deadline(opp.deadline, reference_date=today_utc)
    dl_quote = _find_quote(opp, {"deadline"})
    if dl["status"] == "EXPIRED":
        tier1.append(
            CriterionCheck(
                requirement_id="t1_deadline",
                tier="tier1_hard",
                category="deadline",
                requirement_text=f"Application deadline {opp.deadline}",
                importance="mandatory",
                status="MISSING",
                supporting_quote=dl_quote,
                profile_state="verified",
                reason=f"Application deadline ({opp.deadline}) expired {abs(dl['days_remaining'])} day(s) ago (UTC).",
                confidence="high",
            )
        )
    elif dl["status"] == "INVALID":
        tier1.append(
            CriterionCheck(
                requirement_id="t1_deadline",
                tier="tier1_hard",
                category="deadline",
                requirement_text=f"Application deadline '{opp.deadline}'",
                importance="mandatory",
                status="CONFLICT",
                supporting_quote=dl_quote,
                profile_state="verified",
                reason=dl.get("error", "Invalid deadline format; requires manual review."),
                confidence="low",
            )
        )
    elif dl["status"] == "NO_DEADLINE":
        tier1.append(
            CriterionCheck(
                requirement_id="t1_deadline",
                tier="tier1_hard",
                category="deadline",
                requirement_text="Application deadline (Rolling / Unspecified)",
                importance="mandatory",
                status="MATCHED",
                supporting_quote=dl_quote,
                profile_state="verified",
                reason="No closing deadline specified; treated as open unless posting states otherwise.",
                confidence="high",
            )
        )
    else:
        tier1.append(
            CriterionCheck(
                requirement_id="t1_deadline",
                tier="tier1_hard",
                category="deadline",
                requirement_text=f"Active deadline ({opp.deadline})",
                importance="mandatory",
                status="MATCHED",
                supporting_quote=dl_quote,
                profile_state="verified",
                reason=f"Active deadline with {dl['days_remaining']} day(s) remaining (UTC).",
                confidence="high",
            )
        )

    # 2. Graduation Year window / cohort list
    grad_state, grad_age = _get_field_state(
        candidate, "graduation_year", candidate.graduation_year is not None, now_utc
    )
    grad_quote = _find_quote(opp, {"graduation_year"})
    has_range = opp.min_graduation_year is not None or opp.max_graduation_year is not None
    has_list = len(opp.target_graduation_years) > 0

    if (
        opp.min_graduation_year is not None
        and opp.max_graduation_year is not None
        and opp.min_graduation_year > opp.max_graduation_year
    ):
        tier1.append(
            CriterionCheck(
                requirement_id="t1_grad_year",
                tier="tier1_hard",
                category="graduation_year",
                requirement_text="Graduation year range",
                importance="mandatory",
                status="CONFLICT",
                supporting_quote=grad_quote,
                profile_field="graduation_year",
                profile_state=grad_state,
                reason=f"Conflicting extracted graduation range ({opp.min_graduation_year} > {opp.max_graduation_year}).",
                confidence="low",
            )
        )
    elif has_range or has_list:
        in_range = True
        if opp.min_graduation_year is not None and candidate.graduation_year < opp.min_graduation_year:
            in_range = False
        if opp.max_graduation_year is not None and candidate.graduation_year > opp.max_graduation_year:
            in_range = False
        in_list = (not has_list) or (candidate.graduation_year in opp.target_graduation_years)
        eligible_grad = in_range and in_list

        window_desc = (
            f"{opp.target_graduation_years}"
            if has_list
            else f"{opp.min_graduation_year or '...'}–{opp.max_graduation_year or '...'}"
        )
        if not eligible_grad:
            tier1.append(
                CriterionCheck(
                    requirement_id="t1_grad_year",
                    tier="tier1_hard",
                    category="graduation_year",
                    requirement_text=f"Eligible graduation cohort: {window_desc}",
                    importance="mandatory",
                    status="MISSING",
                    supporting_quote=grad_quote,
                    profile_field="graduation_year",
                    profile_state=grad_state,
                    reason=f"Profile graduation year ({candidate.graduation_year}) falls outside required cohort {window_desc}.",
                    confidence="high",
                )
            )
        elif grad_state in {"outdated", "document_extracted"}:
            tier1.append(
                CriterionCheck(
                    requirement_id="t1_grad_year",
                    tier="tier1_hard",
                    category="graduation_year",
                    requirement_text=f"Eligible graduation cohort: {window_desc}",
                    importance="mandatory",
                    status="NEEDS_CONFIRMATION",
                    supporting_quote=grad_quote,
                    profile_field="graduation_year",
                    profile_state=grad_state,
                    reason=(
                        f"Graduation year ({candidate.graduation_year}) was extracted from a document and still needs confirmation."
                        if grad_state == "document_extracted"
                        else f"Graduation year ({candidate.graduation_year}) matches, but was last updated {grad_age} days ago."
                    ),
                    confidence="medium",
                )
            )
        else:
            tier1.append(
                CriterionCheck(
                    requirement_id="t1_grad_year",
                    tier="tier1_hard",
                    category="graduation_year",
                    requirement_text=f"Eligible graduation cohort: {window_desc}",
                    importance="mandatory",
                    status="MATCHED",
                    supporting_quote=grad_quote,
                    profile_field="graduation_year",
                    profile_state=grad_state,
                    reason=f"Graduation year {candidate.graduation_year} is within allowed cohort {window_desc}.",
                    confidence="high",
                )
            )

    # 3. Geography & Residency
    loc_val = (candidate.location or "").strip()
    loc_state, loc_age = _get_field_state(candidate, "location", bool(loc_val), now_utc)
    geo_quote = _find_quote(opp, {"geography", "residency"})

    if opp.eligible_countries:
        if not loc_val:
            tier1.append(
                CriterionCheck(
                    requirement_id="t1_geography",
                    tier="tier1_hard",
                    category="geography",
                    requirement_text=f"Eligible countries/regions: {', '.join(opp.eligible_countries)}",
                    importance="mandatory",
                    status="NEEDS_CONFIRMATION",
                    supporting_quote=geo_quote,
                    profile_field="location",
                    profile_state="missing",
                    reason="Add your current location to verify geographic eligibility.",
                    confidence="high",
                )
            )
        else:
            geo_match = _region_matches(loc_val, opp.eligible_countries)
            if geo_match is False:
                tier1.append(
                    CriterionCheck(
                        requirement_id="t1_geography",
                        tier="tier1_hard",
                        category="geography",
                        requirement_text=f"Eligible countries/regions: {', '.join(opp.eligible_countries)}",
                        importance="mandatory",
                        status="MISSING",
                        supporting_quote=geo_quote,
                        profile_field="location",
                        profile_state=loc_state,
                        reason=f"Profile location '{loc_val}' does not match allowed regions: {', '.join(opp.eligible_countries)}.",
                        confidence="high",
                    )
                )
            elif geo_match is None or loc_state == "outdated":
                tier1.append(
                    CriterionCheck(
                        requirement_id="t1_geography",
                        tier="tier1_hard",
                        category="geography",
                        requirement_text=f"Eligible countries/regions: {', '.join(opp.eligible_countries)}",
                        importance="mandatory",
                        status="NEEDS_CONFIRMATION",
                        supporting_quote=geo_quote,
                        profile_field="location",
                        profile_state=loc_state,
                        reason=(
                            f"Location was updated {loc_age} days ago; please confirm."
                            if loc_state == "outdated"
                            else f"Could not conclusively confirm '{loc_val}' against {', '.join(opp.eligible_countries)}."
                        ),
                        confidence="medium",
                    )
                )
            else:
                tier1.append(
                    CriterionCheck(
                        requirement_id="t1_geography",
                        tier="tier1_hard",
                        category="geography",
                        requirement_text=f"Eligible countries/regions: {', '.join(opp.eligible_countries)}",
                        importance="mandatory",
                        status="MATCHED",
                        supporting_quote=geo_quote,
                        profile_field="location",
                        profile_state=loc_state,
                        reason=f"Location '{loc_val}' matches allowed regions ({', '.join(opp.eligible_countries)}).",
                        confidence="high",
                    )
                )

    if opp.residency_required:
        if not loc_val:
            tier1.append(
                CriterionCheck(
                    requirement_id="t1_residency",
                    tier="tier1_hard",
                    category="residency",
                    requirement_text=f"Residency requirement: {opp.residency_required}",
                    importance="mandatory",
                    status="NEEDS_CONFIRMATION",
                    supporting_quote=geo_quote,
                    profile_field="location",
                    profile_state="missing",
                    reason=f"Role requires residency ({opp.residency_required}); please confirm your current residency.",
                    confidence="high",
                )
            )
        else:
            res_match = _region_matches(loc_val, [opp.residency_required])
            if res_match is False:
                tier1.append(
                    CriterionCheck(
                        requirement_id="t1_residency",
                        tier="tier1_hard",
                        category="residency",
                        requirement_text=f"Residency requirement: {opp.residency_required}",
                        importance="mandatory",
                        status="MISSING",
                        supporting_quote=geo_quote,
                        profile_field="location",
                        profile_state=loc_state,
                        reason=f"Profile location '{loc_val}' does not satisfy residency requirement: {opp.residency_required}.",
                        confidence="high",
                    )
                )
            elif res_match is None or loc_state == "outdated":
                tier1.append(
                    CriterionCheck(
                        requirement_id="t1_residency",
                        tier="tier1_hard",
                        category="residency",
                        requirement_text=f"Residency requirement: {opp.residency_required}",
                        importance="mandatory",
                        status="NEEDS_CONFIRMATION",
                        supporting_quote=geo_quote,
                        profile_field="location",
                        profile_state=loc_state,
                        reason=f"Confirm residency eligibility for {opp.residency_required}.",
                        confidence="medium",
                    )
                )
            else:
                tier1.append(
                    CriterionCheck(
                        requirement_id="t1_residency",
                        tier="tier1_hard",
                        category="residency",
                        requirement_text=f"Residency requirement: {opp.residency_required}",
                        importance="mandatory",
                        status="MATCHED",
                        supporting_quote=geo_quote,
                        profile_field="location",
                        profile_state=loc_state,
                        reason=f"Location '{loc_val}' satisfies {opp.residency_required}.",
                        confidence="high",
                    )
                )

    # 4. Work Authorization & Sponsorship (NEVER inferred from location!)
    if opp.work_authorization_required or opp.sponsorship_offered is False:
        wa_label = opp.work_authorization_required or "Work authorization without sponsorship"
        wa_quote = _find_quote(opp, {"work_authorization"})
        wa_state, wa_age = _get_field_state(
            candidate, "work_authorizations", len(candidate.work_authorizations) > 0, now_utc
        )
        target_region_str = opp.work_authorization_required or ", ".join(opp.eligible_countries) or opp.location
        matching_record = _find_matching_work_auth(candidate.work_authorizations, target_region_str)

        if matching_record is None or matching_record.authorization_type == "unknown":
            tier1.append(
                CriterionCheck(
                    requirement_id="t1_work_auth",
                    tier="tier1_hard",
                    category="work_authorization",
                    requirement_text=wa_label,
                    importance="mandatory",
                    status="NEEDS_CONFIRMATION",
                    supporting_quote=wa_quote,
                    profile_field="work_authorizations",
                    profile_state="missing" if matching_record is None else wa_state,
                    reason=(
                        "Work authorization is unknown and is never inferred from location. "
                        f"Confirm whether you hold authorization for '{wa_label}'."
                    ),
                    confidence="high",
                )
            )
        elif (
            (matching_record.authorization_type == "needs_sponsorship" or matching_record.requires_sponsorship is True)
            and opp.sponsorship_offered is False
        ):
            tier1.append(
                CriterionCheck(
                    requirement_id="t1_work_auth",
                    tier="tier1_hard",
                    category="work_authorization",
                    requirement_text=wa_label,
                    importance="mandatory",
                    status="MISSING",
                    supporting_quote=wa_quote,
                    profile_field="work_authorizations",
                    profile_state=wa_state,
                    reason="Posting states visa sponsorship is not available, and your profile indicates sponsorship is needed.",
                    confidence="high",
                )
            )
        elif matching_record.requires_sponsorship is None:
            tier1.append(
                CriterionCheck(
                    requirement_id="t1_work_auth",
                    tier="tier1_hard",
                    category="work_authorization",
                    requirement_text=wa_label,
                    importance="mandatory",
                    status="NEEDS_CONFIRMATION",
                    supporting_quote=wa_quote,
                    profile_field="work_authorizations",
                    profile_state=wa_state,
                    reason="Confirm whether you require visa sponsorship for this region.",
                    confidence="medium",
                )
            )
        else:
            rec_ts = _parse_iso_datetime(matching_record.updated_at)
            rec_outdated = (
                (rec_ts is not None and (now_utc - rec_ts).days > 180)
                or wa_state == "outdated"
            )
            if rec_outdated:
                tier1.append(
                    CriterionCheck(
                        requirement_id="t1_work_auth",
                        tier="tier1_hard",
                        category="work_authorization",
                        requirement_text=wa_label,
                        importance="mandatory",
                        status="NEEDS_CONFIRMATION",
                        supporting_quote=wa_quote,
                        profile_field="work_authorizations",
                        profile_state="outdated",
                        reason=f"Saved work authorization for {matching_record.region} may be outdated; confirm it is still valid.",
                        confidence="medium",
                    )
                )
            else:
                tier1.append(
                    CriterionCheck(
                        requirement_id="t1_work_auth",
                        tier="tier1_hard",
                        category="work_authorization",
                        requirement_text=wa_label,
                        importance="mandatory",
                        status="MATCHED",
                        supporting_quote=wa_quote,
                        profile_field="work_authorizations",
                        profile_state=wa_state,
                        reason=f"Authorized via profile declaration ({matching_record.region}: {matching_record.authorization_type}).",
                        confidence="high",
                    )
                )

    # 5. Education Level
    if opp.required_education_levels:
        edu_state, edu_age = _get_field_state(
            candidate, "education_level", bool(candidate.education_level.strip()), now_utc
        )
        edu_quote = _find_quote(opp, {"education_level"})
        cand_groups = _norm_edu_groups(candidate.education_level)
        req_groups: set[str] = set()
        for lvl in opp.required_education_levels:
            req_groups |= _norm_edu_groups(lvl)
        if not cand_groups or not req_groups:
            tier1.append(
                CriterionCheck(
                    requirement_id="t1_education",
                    tier="tier1_hard",
                    category="education_level",
                    requirement_text=f"Education level: {', '.join(opp.required_education_levels)}",
                    importance="mandatory",
                    status="NEEDS_CONFIRMATION",
                    supporting_quote=edu_quote,
                    profile_field="education_level",
                    profile_state=edu_state,
                    reason=f"Confirm your education level ({candidate.education_level}) matches {', '.join(opp.required_education_levels)}.",
                    confidence="medium",
                )
            )
        elif not (cand_groups & req_groups):
            tier1.append(
                CriterionCheck(
                    requirement_id="t1_education",
                    tier="tier1_hard",
                    category="education_level",
                    requirement_text=f"Education level: {', '.join(opp.required_education_levels)}",
                    importance="mandatory",
                    status="MISSING",
                    supporting_quote=edu_quote,
                    profile_field="education_level",
                    profile_state=edu_state,
                    reason=f"Profile education level '{candidate.education_level}' does not match required levels: {', '.join(opp.required_education_levels)}.",
                    confidence="high",
                )
            )
        else:
            tier1.append(
                CriterionCheck(
                    requirement_id="t1_education",
                    tier="tier1_hard",
                    category="education_level",
                    requirement_text=f"Education level: {', '.join(opp.required_education_levels)}",
                    importance="mandatory",
                    status="NEEDS_CONFIRMATION" if edu_state == "outdated" else "MATCHED",
                    supporting_quote=edu_quote,
                    profile_field="education_level",
                    profile_state=edu_state,
                    reason=(
                        f"Education level matches, but was updated {edu_age} days ago."
                        if edu_state == "outdated"
                        else f"Education level '{candidate.education_level}' matches."
                    ),
                    confidence="high",
                )
            )

    # ---- TIER 2: REQUIRED QUALIFICATIONS & TIER 3: PREFERRED ----
    skills_state, skills_age = _get_field_state(
        candidate, "skills", len(candidate.skills) > 0, now_utc
    )
    cand_skills_norm = {_norm_skill(s) for s in candidate.skills if s.strip()}

    # Evaluate mandatory skills
    uncertain_skills: set[str] = {
        _norm_skill(r.extracted_value or r.text)
        for r in opp.requirements
        if r.category == "skill" and r.importance == "uncertain"
    }

    for idx, skill in enumerate(opp.mandatory_skills):
        cleaned = skill.strip()
        if not cleaned:
            continue
        norm = _norm_skill(cleaned)
        quote = next(
            (
                r.supporting_quote
                for r in opp.requirements
                if r.category == "skill" and _norm_skill(r.extracted_value or r.text) == norm
            ),
            "",
        )
        if norm in uncertain_skills:
            tier2.append(
                CriterionCheck(
                    requirement_id=f"t2_skill_{idx}",
                    tier="tier2_required",
                    category="skill",
                    requirement_text=cleaned,
                    importance="uncertain",
                    status="NEEDS_CONFIRMATION",
                    supporting_quote=quote,
                    profile_field="skills",
                    profile_state=skills_state,
                    reason=f"Announcement wording is ambiguous on whether '{cleaned}' is strictly mandatory.",
                    confidence="low",
                )
            )
        elif not candidate.skills:
            tier2.append(
                CriterionCheck(
                    requirement_id=f"t2_skill_{idx}",
                    tier="tier2_required",
                    category="skill",
                    requirement_text=cleaned,
                    importance="mandatory",
                    status="UNVERIFIED",
                    supporting_quote=quote,
                    profile_field="skills",
                    profile_state="missing",
                    reason=f"Profile lists no skills yet; add your skills to verify '{cleaned}'.",
                    confidence="high",
                )
            )
        elif norm in cand_skills_norm:
            tier2.append(
                CriterionCheck(
                    requirement_id=f"t2_skill_{idx}",
                    tier="tier2_required",
                    category="skill",
                    requirement_text=cleaned,
                    importance="mandatory",
                    status=(
                        "NEEDS_CONFIRMATION"
                        if skills_state in {"outdated", "document_extracted"}
                        else "MATCHED"
                    ),
                    supporting_quote=quote,
                    profile_field="skills",
                    profile_state=skills_state,
                    reason=(
                        f"Matched '{cleaned}' in unreviewed document extraction; confirm in Profile Verification Center."
                        if skills_state == "document_extracted"
                        else f"Matched '{cleaned}', but profile skills have not been updated in {skills_age} days."
                        if skills_state == "outdated"
                        else f"Matched in student profile skills ({cleaned}; status={skills_state})."
                    ),
                    confidence="high",
                )
            )
        else:
            tier2.append(
                CriterionCheck(
                    requirement_id=f"t2_skill_{idx}",
                    tier="tier2_required",
                    category="skill",
                    requirement_text=cleaned,
                    importance="mandatory",
                    status="MISSING",
                    supporting_quote=quote,
                    profile_field="skills",
                    profile_state=skills_state,
                    reason=f"Required skill '{cleaned}' is not in student profile skills.",
                    confidence="high",
                )
            )

    # Evaluate Years of Experience (routes to Tier 2 or Tier 3 depending on importance!)
    if opp.min_years_experience is not None and opp.min_years_experience > 0:
        effective_exp_years = candidate.experience_years
        if effective_exp_years is None and candidate.experience_records:
            _, _, computed_years = compute_experience_durations(
                candidate.experience_records, reference_date=now_utc.date()
            )
            effective_exp_years = computed_years

        exp_state, exp_age = _get_field_state(
            candidate,
            "experience_years",
            effective_exp_years is not None,
            now_utc,
        )
        exp_quote = _find_quote(opp, {"experience_years"})
        importance = opp.experience_importance or "mandatory"

        if importance == "preferred":
            matched_pref_exp = (
                effective_exp_years is not None
                and effective_exp_years >= opp.min_years_experience
            )
            tier3.append(
                CriterionCheck(
                    requirement_id="t3_experience",
                    tier="tier3_preferred",
                    category="experience_years",
                    requirement_text=f"Preferred {opp.min_years_experience}+ years of experience",
                    importance="preferred",
                    status="MATCHED" if matched_pref_exp else "MISSING",
                    supporting_quote=exp_quote,
                    profile_field="experience_years",
                    profile_state=exp_state,
                    reason=(
                        f"Profile reports {effective_exp_years} years (>= {opp.min_years_experience})."
                        if matched_pref_exp
                        else f"Preferred {opp.min_years_experience}+ years (not required for eligibility)."
                    ),
                    confidence="high",
                )
            )
        elif importance == "uncertain":
            tier2.append(
                CriterionCheck(
                    requirement_id="t2_experience",
                    tier="tier2_required",
                    category="experience_years",
                    requirement_text=f"{opp.min_years_experience}+ years experience (uncertain if required)",
                    importance="uncertain",
                    status="NEEDS_CONFIRMATION",
                    supporting_quote=exp_quote,
                    profile_field="experience_years",
                    profile_state=exp_state,
                    reason=f"Posting mentions {opp.min_years_experience}+ years ambiguously; verify on original posting.",
                    confidence="low",
                )
            )
        else:
            if effective_exp_years is None:
                project_note = (
                    f" Note: {len(candidate.project_records)} project record(s) listed, which provide practical context but do not count as formal employment years."
                    if candidate.project_records
                    else ""
                )
                tier2.append(
                    CriterionCheck(
                        requirement_id="t2_experience",
                        tier="tier2_required",
                        category="experience_years",
                        requirement_text=f"Minimum {opp.min_years_experience}+ years of experience",
                        importance="mandatory",
                        status="UNVERIFIED",
                        supporting_quote=exp_quote,
                        profile_field="experience_years",
                        profile_state="missing",
                        reason=f"Role requires {opp.min_years_experience}+ years; add years of experience or confirmed work history to your profile.{project_note}",
                        confidence="high",
                    )
                )
            elif effective_exp_years < opp.min_years_experience:
                tier2.append(
                    CriterionCheck(
                        requirement_id="t2_experience",
                        tier="tier2_required",
                        category="experience_years",
                        requirement_text=f"Minimum {opp.min_years_experience}+ years of experience",
                        importance="mandatory",
                        status="MISSING",
                        supporting_quote=exp_quote,
                        profile_field="experience_years",
                        profile_state=exp_state,
                        reason=f"Profile lists {effective_exp_years} years of formal/internship experience, below required {opp.min_years_experience}+ years.",
                        confidence="high",
                    )
                )
            elif exp_state in {"outdated", "document_extracted"}:
                tier2.append(
                    CriterionCheck(
                        requirement_id="t2_experience",
                        tier="tier2_required",
                        category="experience_years",
                        requirement_text=f"Minimum {opp.min_years_experience}+ years of experience",
                        importance="mandatory",
                        status="NEEDS_CONFIRMATION",
                        supporting_quote=exp_quote,
                        profile_field="experience_years",
                        profile_state=exp_state,
                        reason=(
                            "Experience was extracted from a document and still awaits student review/confirmation."
                            if exp_state == "document_extracted"
                            else f"Experience ({effective_exp_years}y) meets requirement, but was updated {exp_age} days ago."
                        ),
                        confidence="medium",
                    )
                )
            else:
                tier2.append(
                    CriterionCheck(
                        requirement_id="t2_experience",
                        tier="tier2_required",
                        category="experience_years",
                        requirement_text=f"Minimum {opp.min_years_experience}+ years of experience",
                        importance="mandatory",
                        status="MATCHED",
                        supporting_quote=exp_quote,
                        profile_field="experience_years",
                        profile_state=exp_state,
                        reason=f"Profile experience ({effective_exp_years} years, status={exp_state}) meets {opp.min_years_experience}+ requirement.",
                        confidence="high",
                    )
                )

    # Surface Project Records transparently in Tier 3 without counting as professional employment
    if candidate.project_records:
        tier3.append(
            CriterionCheck(
                requirement_id="t3_projects_evidence",
                tier="tier3_preferred",
                category="other",
                requirement_text=f"Practical project portfolio ({len(candidate.project_records)} project(s))",
                importance="preferred",
                status="MATCHED",
                profile_field="project_records",
                profile_state="user_confirmed" if candidate.field_metadata.get("project_records") else "user_provided",
                reason="Demonstrates applied technical experience (counted toward practical fit, not formal employment duration).",
                confidence="high",
            )
        )

    # Evaluate Required Languages
    if opp.required_languages:
        lang_state, _ = _get_field_state(
            candidate, "languages", len(candidate.languages) > 0, now_utc
        )
        cand_langs = {l.strip().lower() for l in candidate.languages if l.strip()}
        for idx, lang in enumerate(opp.required_languages):
            if not cand_langs:
                tier2.append(
                    CriterionCheck(
                        requirement_id=f"t2_lang_{idx}",
                        tier="tier2_required",
                        category="language",
                        requirement_text=f"Required language: {lang}",
                        importance="mandatory",
                        status="UNVERIFIED",
                        profile_field="languages",
                        profile_state="missing",
                        reason=f"Add languages to your profile to verify '{lang}'.",
                        confidence="high",
                    )
                )
            elif lang.strip().lower() in cand_langs:
                tier2.append(
                    CriterionCheck(
                        requirement_id=f"t2_lang_{idx}",
                        tier="tier2_required",
                        category="language",
                        requirement_text=f"Required language: {lang}",
                        importance="mandatory",
                        status="MATCHED",
                        profile_field="languages",
                        profile_state=lang_state,
                        reason=f"Language '{lang}' confirmed in profile.",
                        confidence="high",
                    )
                )
            else:
                tier2.append(
                    CriterionCheck(
                        requirement_id=f"t2_lang_{idx}",
                        tier="tier2_required",
                        category="language",
                        requirement_text=f"Required language: {lang}",
                        importance="mandatory",
                        status="MISSING",
                        profile_field="languages",
                        profile_state=lang_state,
                        reason=f"Required language '{lang}' missing from listed profile languages.",
                        confidence="high",
                    )
                )

    # Evaluate remaining Tier-3 preferred skills
    for idx, pskill in enumerate(opp.preferred_skills):
        cleaned = pskill.strip()
        if not cleaned:
            continue
        norm = _norm_skill(cleaned)
        matched_pref = norm in cand_skills_norm
        tier3.append(
            CriterionCheck(
                requirement_id=f"t3_skill_{idx}",
                tier="tier3_preferred",
                category="skill",
                requirement_text=f"Preferred skill: {cleaned}",
                importance="preferred",
                status="MATCHED" if matched_pref else "MISSING",
                profile_field="skills",
                profile_state=skills_state,
                reason=(
                    f"Matched preferred skill '{cleaned}'."
                    if matched_pref
                    else f"Preferred skill '{cleaned}' is optional and does not disqualify."
                ),
                confidence="high",
            )
        )

    # Any extracted uncertain Tier-1 requirement not already evaluated explicitly
    for idx, req in enumerate(opp.requirements):
        if req.importance == "uncertain" and req.category not in {"skill", "experience_years"}:
            tier1.append(
                CriterionCheck(
                    requirement_id=req.id or f"t1_uncertain_{idx}",
                    tier="tier1_hard",
                    category=req.category,
                    requirement_text=req.text,
                    importance="uncertain",
                    status="NEEDS_CONFIRMATION",
                    supporting_quote=req.supporting_quote,
                    profile_state="missing",
                    reason="Requirement wording in announcement is ambiguous; review original posting.",
                    confidence=req.confidence,
                    source_location=req.source_location,
                )
            )

    # Cross-source conflicts
    peer_conflicts = _detect_cross_source_conflicts(opp, peer_opportunities or [], now_utc)
    tier1.extend(peer_conflicts)

    # ---- OUTCOME PRECEDENCE RESOLUTION ----
    # 1. NOT_ELIGIBLE always wins over any uncertainty/conflicts elsewhere
    mandatory_checks = tier1 + [c for c in tier2 if c.importance == "mandatory"]
    all_t1_t2 = tier1 + tier2

    blocking_reasons = [
        c.reason
        for c in mandatory_checks
        if c.status == "MISSING"
    ]
    conflict_warnings = [
        c.reason
        for c in all_t1_t2
        if c.status == "CONFLICT"
    ]
    confirmation_prompts = [
        c.reason
        for c in all_t1_t2
        if c.status in {"NEEDS_CONFIRMATION", "UNVERIFIED"}
    ]

    if blocking_reasons:
        outcome: EligibilityOutcome = "NOT_ELIGIBLE"
        summary = f"Not eligible: {blocking_reasons[0]}"
        audit_trail.append("Precedence 1 -> NOT_ELIGIBLE due to confirmed mandatory failure.")
    elif opp.extraction_failed or conflict_warnings:
        outcome = "NEEDS_REVIEW"
        summary = (
            conflict_warnings[0]
            if conflict_warnings
            else "Extraction incomplete or invalid; manual review required."
        )
        audit_trail.append("Precedence 2 -> NEEDS_REVIEW due to extraction failure or conflicting evidence.")
    elif confirmation_prompts or completeness in {"legacy_minimal", "partial_extraction"}:
        outcome = "POTENTIALLY_ELIGIBLE"
        if confirmation_prompts:
            summary = f"Potentially eligible: {confirmation_prompts[0]}"
        else:
            summary = completeness_warnings[0] if completeness_warnings else "Potentially eligible; incomplete extraction."
        audit_trail.append("Precedence 3 -> POTENTIALLY_ELIGIBLE due to unverified/uncertain/legacy criteria.")
    else:
        outcome = "ELIGIBLE"
        summary = "Eligible: all evaluated Tier-1 and Tier-2 mandatory criteria matched."
        audit_trail.append("Precedence 4 -> ELIGIBLE (structured v2, zero blockers or uncertainties).")

    return EligibilityReport(
        outcome=outcome,
        assessment_completeness=completeness,
        schema_version=opp.schema_version,
        engine_version=ENGINE_VERSION,
        summary=summary,
        tier1_checks=tier1,
        tier2_checks=tier2,
        tier3_checks=tier3,
        blocking_reasons=blocking_reasons,
        confirmation_prompts=confirmation_prompts,
        conflict_warnings=conflict_warnings,
        completeness_warnings=completeness_warnings,
        audit_trail=audit_trail,
    )


def extract_skill_summary(report: EligibilityReport) -> tuple[list[str], list[str]]:
    """Extracts (matched_skills, missing_skills) consistently from Tier-2 checks."""
    matched = [
        c.requirement_text
        for c in report.tier2_checks
        if c.category == "skill" and c.status == "MATCHED"
    ]
    missing = [
        c.requirement_text
        for c in report.tier2_checks
        if c.category == "skill" and c.status in {"MISSING", "UNVERIFIED"}
    ]
    return matched, missing
