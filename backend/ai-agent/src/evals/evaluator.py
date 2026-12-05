from typing import Optional
from google import genai
from pydantic import BaseModel, Field

from src.schemas.assessment import AssessmentResult
from src.schemas.opportunity import OpportunitySchema, OpportunityType
from src.schemas.profile import CandidateProfile
from src.services.assessment_service import assess_candidate_for_opportunity


class AssessmentEvalCase(BaseModel):
    """One labeled ground-truth scenario for evaluating the assessment agent."""
    name: str
    candidate: CandidateProfile
    opportunity: OpportunitySchema
    expected_eligible: bool
    expected_outcome: Optional[str] = None
    expected_deadline_status: str
    expected_missing_skills: list[str] = Field(default_factory=list)
    expected_tools: list[str] = Field(
        default_factory=lambda: ["verify_deadline", "check_student_eligibility"]
    )


class EvalCaseReport(BaseModel):
    """Per-case grading report separating trajectory accuracy from outcome accuracy."""
    case_name: str
    trajectory_passed: bool
    outcome_passed: bool
    passed: bool
    called_tools: list[str] = Field(default_factory=list)
    missing_expected_tools: list[str] = Field(default_factory=list)
    details: str


class EvalSuiteSummary(BaseModel):
    """Aggregate benchmark metrics across the golden evaluation dataset."""
    total_cases: int
    passed_cases: int
    trajectory_accuracy: float
    outcome_accuracy: float
    overall_pass_rate: float
    reports: list[EvalCaseReport] = Field(default_factory=list)


GOLDEN_ASSESSMENT_CASES: list[AssessmentEvalCase] = [
    AssessmentEvalCase(
        name="eligible_active_match",
        candidate=CandidateProfile(
            name="Selam",
            graduation_year=2028,
            skills=["Python", "SQL", "Git"],
        ),
        opportunity=OpportunitySchema(
            title="Backend Engineering Intern",
            organization="AddisTech",
            opportunity_type=OpportunityType.INTERNSHIP,
            deadline="2030-12-31",
            is_remote=True,
            location="Remote",
            mandatory_skills=["Python", "SQL"],
            target_graduation_years=[2027, 2028],
            schema_version=2,
        ),
        expected_eligible=True,
        expected_outcome="ELIGIBLE",
        expected_deadline_status="ACTIVE",
    ),
    AssessmentEvalCase(
        name="expired_deadline_rejection",
        candidate=CandidateProfile(
            name="Dawit",
            graduation_year=2027,
            skills=["Python", "PyTorch"],
        ),
        opportunity=OpportunitySchema(
            title="Expired AI Fellowship",
            organization="OldLab",
            opportunity_type=OpportunityType.FELLOWSHIP,
            deadline="2020-01-01",
            is_remote=False,
            location="London, UK",
            mandatory_skills=["Python", "PyTorch"],
            target_graduation_years=[2027],
            schema_version=2,
        ),
        expected_eligible=False,
        expected_outcome="NOT_ELIGIBLE",
        expected_deadline_status="EXPIRED",
    ),
    AssessmentEvalCase(
        name="wrong_graduation_year",
        candidate=CandidateProfile(
            name="Bob",
            graduation_year=2022,
            skills=["Python", "SQL"],
        ),
        opportunity=OpportunitySchema(
            title="Campus Summer Internship",
            organization="EthioTech",
            opportunity_type=OpportunityType.INTERNSHIP,
            deadline="2030-12-31",
            is_remote=False,
            location="Addis Ababa",
            mandatory_skills=["Python", "SQL"],
            target_graduation_years=[2027, 2028],
            schema_version=2,
        ),
        expected_eligible=False,
        expected_outcome="NOT_ELIGIBLE",
        expected_deadline_status="ACTIVE",
    ),
    AssessmentEvalCase(
        name="missing_mandatory_skill",
        candidate=CandidateProfile(
            name="Amanuel",
            graduation_year=2027,
            skills=["Python", "Docker"],
        ),
        opportunity=OpportunitySchema(
            title="Cloud DevOps Intern",
            organization="AWS",
            opportunity_type=OpportunityType.INTERNSHIP,
            deadline="2030-12-31",
            is_remote=True,
            location="Remote",
            mandatory_skills=["Docker", "Kubernetes"],
            target_graduation_years=[2027],
            schema_version=2,
        ),
        expected_eligible=False,
        expected_outcome="NOT_ELIGIBLE",
        expected_deadline_status="ACTIVE",
        expected_missing_skills=["Kubernetes"],
    ),
    AssessmentEvalCase(
        name="open_graduation_year_allowed",
        candidate=CandidateProfile(
            name="Hana",
            graduation_year=2024,
            skills=["React", "TypeScript"],
        ),
        opportunity=OpportunitySchema(
            title="Open Frontend Fellowship",
            organization="OpenWeb",
            opportunity_type=OpportunityType.FELLOWSHIP,
            deadline="2030-12-31",
            is_remote=True,
            location="Remote",
            mandatory_skills=["React", "TypeScript"],
            target_graduation_years=[],
            schema_version=2,
        ),
        expected_eligible=True,
        expected_outcome="ELIGIBLE",
        expected_deadline_status="ACTIVE",
    ),
    AssessmentEvalCase(
        name="case_insensitive_skills",
        candidate=CandidateProfile(
            name="Yonas",
            graduation_year=2027,
            skills=["python", "sql"],
        ),
        opportunity=OpportunitySchema(
            title="Data Intern",
            organization="DataCorp",
            opportunity_type=OpportunityType.INTERNSHIP,
            deadline="2030-12-31",
            is_remote=True,
            location="Remote",
            mandatory_skills=["Python", "SQL"],
            target_graduation_years=[2027],
            schema_version=2,
        ),
        expected_eligible=True,
        expected_outcome="ELIGIBLE",
        expected_deadline_status="ACTIVE",
    ),
]


def evaluate_assessment_case(
    case: AssessmentEvalCase,
    result: AssessmentResult,
) -> EvalCaseReport:
    """Grades a single AssessmentResult against ground-truth trajectory and outcome."""
    called_tools = [step.action for step in result.trace.steps]
    missing_tools = [t for t in case.expected_tools if t not in called_tools]
    trajectory_passed = len(missing_tools) == 0

    actual_missing = {s.strip().lower() for s in result.missing_skills}
    expected_missing = {s.strip().lower() for s in case.expected_missing_skills}

    outcome_checks = [
        result.is_eligible == case.expected_eligible,
        result.deadline_status == case.expected_deadline_status,
        actual_missing == expected_missing,
    ]
    if case.expected_outcome and result.eligibility is not None:
        outcome_checks.append(result.eligibility.outcome == case.expected_outcome)
    outcome_passed = all(outcome_checks)
    passed = trajectory_passed and outcome_passed

    details = (
        f"eligible={result.is_eligible} (expected {case.expected_eligible}), "
        f"deadline={result.deadline_status} (expected {case.expected_deadline_status}), "
        f"missing_skills={result.missing_skills}, missing_tools={missing_tools}"
    )

    return EvalCaseReport(
        case_name=case.name,
        trajectory_passed=trajectory_passed,
        outcome_passed=outcome_passed,
        passed=passed,
        called_tools=called_tools,
        missing_expected_tools=missing_tools,
        details=details,
    )


def run_assessment_eval_suite(
    cases: Optional[list[AssessmentEvalCase]] = None,
    client: Optional[genai.Client] = None,
) -> EvalSuiteSummary:
    """Runs the live evaluation dataset against the ReAct assessment agent."""
    target_cases = cases if cases is not None else GOLDEN_ASSESSMENT_CASES
    reports: list[EvalCaseReport] = []

    for case in target_cases:
        result = assess_candidate_for_opportunity(
            candidate=case.candidate,
            opportunity=case.opportunity,
            client=client,
        )
        reports.append(evaluate_assessment_case(case, result))

    total = len(reports)
    if total == 0:
        return EvalSuiteSummary(
            total_cases=0,
            passed_cases=0,
            trajectory_accuracy=0.0,
            outcome_accuracy=0.0,
            overall_pass_rate=0.0,
            reports=[],
        )

    traj_ok = sum(1 for r in reports if r.trajectory_passed)
    out_ok = sum(1 for r in reports if r.outcome_passed)
    both_ok = sum(1 for r in reports if r.passed)

    return EvalSuiteSummary(
        total_cases=total,
        passed_cases=both_ok,
        trajectory_accuracy=round(traj_ok / total, 4),
        outcome_accuracy=round(out_ok / total, 4),
        overall_pass_rate=round(both_ok / total, 4),
        reports=reports,
    )