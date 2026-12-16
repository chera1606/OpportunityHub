from src.schemas.opportunity import OpportunitySchema, OpportunityType
from src.schemas.profile import CandidateProfile


def check_student_eligibility(
    student_grad_year: int,
    target_grad_years: list[int],
    student_skills: list[str],
    required_skills: list[str],
) -> dict:
    """
    Backward-compatible deterministic tool wrapper delegating to the 3-tier
    eligibility engine so ReAct agents and legacy callers get consistent results.
    """
    from src.services.eligibility_engine import evaluate_eligibility, extract_skill_summary

    candidate = CandidateProfile(
        name="Candidate",
        graduation_year=student_grad_year,
        skills=student_skills,
    )
    opp = OpportunitySchema(
        title="Evaluated Opportunity",
        organization="Target Organization",
        opportunity_type=OpportunityType.INTERNSHIP,
        is_remote=True,
        location="Remote",
        mandatory_skills=required_skills,
        target_graduation_years=target_grad_years,
        schema_version=2,
    )
    report = evaluate_eligibility(candidate, opp)
    matched_skills, missing_skills = extract_skill_summary(report)
    grad_checks = [c for c in report.tier1_checks if c.category == "graduation_year"]
    grad_year_match = all(c.status == "MATCHED" for c in grad_checks) if grad_checks else True

    is_eligible = report.outcome == "ELIGIBLE"
    return {
        "grad_year_checked": student_grad_year,
        "grad_year_match": grad_year_match,
        "matched_skills": matched_skills,
        "missing_skills": missing_skills,
        "is_eligible": is_eligible,
        "outcome": report.outcome,
        "status": "PASS" if is_eligible else "FAIL",
    }
