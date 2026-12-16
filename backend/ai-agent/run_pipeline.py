from src.schemas.profile import CandidateProfile
from src.services.extractor import extract_opportunity_from_text
from src.services.assessment_service import assess_candidate_for_opportunity

# 1. Raw, messy announcement text from social media / website
raw_post = """
 HIRING: Junior Backend Engineering Interns!
Organization: Addis Tech Labs
Location: Addis Ababa (Hybrid)
Deadline: 2026-12-31

Requirements:
- Target: University students graduating in 2027 or 2028.
- Must have solid experience with Python and SQL.
- Nice to have: Docker, Git.
Apply through our portal before the deadline.
"""

print("=" * 60)
print("1️ EXTRACTING STRUCTURED DATA FROM UNSTRUCTURED TEXT")
print("=" * 60)
opportunity = extract_opportunity_from_text(raw_post)
print(f" Extracted Opportunity: {opportunity.title} at {opportunity.organization}")
print(f"    Deadline: {opportunity.deadline}")
print(f"    Target Grad Years (Typed Integers): {opportunity.target_graduation_years}")
print(f"     Required Skills: {opportunity.mandatory_skills}\n")

# 2. Candidate Profile (Alex)
alex = CandidateProfile(
    name="Alex",
    graduation_year=2028,
    skills=["Python", "SQL", "Git", "FastAPI"],
    education_level="Undergraduate"
)
print("=" * 60)
print(f"2️ EVALUATING CANDIDATE: {alex.name} (Class of {alex.graduation_year})")
print("=" * 60)

# 3. Run the Multi-Tool Assessment Service
result = assess_candidate_for_opportunity(candidate=alex, opportunity=opportunity)

print("=" * 60)
print("3️ STRUCTURED ASSESSMENT RESULT")
print("=" * 60)
print(f" Eligible to Apply:  {result.is_eligible}")
print(f" Deadline Status:    {result.deadline_status} ({result.days_remaining} days left)")
print(f" Matched Skills:      {result.matched_skills}")
print(f" Missing Skills:      {result.missing_skills}")
print(f"\n Grounded Summary:\n{result.verdict_summary}")

print("\n" + "=" * 60)
print(f" EXECUTION TRACE ({len(result.trace.steps)} Steps Recorded)")
print("=" * 60)
for step in result.trace.steps:
    print(f"  🔹 Step {step.step_number}: {step.action}() -> Observation: {step.observation}")