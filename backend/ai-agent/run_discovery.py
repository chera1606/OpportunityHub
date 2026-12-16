from src.schemas.profile import CandidateProfile
from src.services.discovery_service import discover_and_assess_opportunities

def main():
    print("======================================================================")
    print("OPPORTUNITYHUB AUTONOMOUS DISCOVERY & ASSESSMENT")
    print("======================================================================")

    # 1. Candidate Profile: Selam is a junior studying Deep Learning
    candidate = CandidateProfile(
        name="Selam",
        graduation_year=2027,
        education_level="Undergraduate",
        skills=["Python", "PyTorch", "Deep Learning", "TensorFlow"]
    )

    print("\n[CANDIDATE PROFILE]")
    print(f"Name: {candidate.name}")
    print(f"Class: {candidate.graduation_year}")
    print(f"Skills: {', '.join(candidate.skills)}")

    print("\n[AGENT] Initiating autonomous ReAct agent loop...")
    print("Workflow: Search Catalog -> Verify Deadlines -> Check Eligibility -> Synthesize")

    # 2. Run Autonomous Discovery Agent
    result = discover_and_assess_opportunities(candidate=candidate, top_k=2)

    # 3. Print Execution Trace
    print("\n======================================================================")
    print(f"EXECUTION TRACE: {len(result.trace.steps)} actions recorded")
    print("======================================================================")
    for step in result.trace.steps:
        print(f"\n[Step {step.step_number}] Action: {step.action}()")
        print(f"Input:       {step.tool_input}")
        print(f"Observation: {step.observation.get('result', step.observation)}")

    # 4. Print Structured Recommendations
    print("\n======================================================================")
    print(f"RECOMMENDATIONS ({len(result.recommendations)})")
    print("======================================================================")
    for idx, rec in enumerate(result.recommendations, 1):
        status = "ELIGIBLE" if rec.is_eligible else "INELIGIBLE"
        print(f"\n{idx}. {rec.title} @ {rec.organization} [{status}]")
        print(f"   Relevance:      {rec.relevance_score:.4f}")
        print(f"   Deadline:       {rec.deadline} ({rec.deadline_status}, {rec.days_remaining} days left)")
        print(f"   Matched Skills: {rec.matched_skills}")
        print(f"   Missing Skills: {rec.missing_skills}")

    # 5. Print Final Summary
    print("\n======================================================================")
    print("AGENT ADVISORY SUMMARY")
    print("======================================================================")
    print(result.summary)
    print("======================================================================")

if __name__ == "__main__":
    main()
