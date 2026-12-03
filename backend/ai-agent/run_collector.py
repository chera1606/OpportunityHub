from src.collectors.pipeline import collect_opportunities_for_candidate
from src.schemas.profile import CandidateProfile
from src.tools.opportunity_search import default_vector_store


def main():
    print("======================================================================")
    print("OPPORTUNITYHUB LIVE PROFILE-DRIVEN COLLECTOR")
    print("======================================================================")

    candidate = CandidateProfile(
        name="Hana",
        graduation_year=2027,
        education_level="Undergraduate",
        target_role="Video Editor",
        skills=["Premiere Pro", "After Effects", "Video Editing", "Motion Graphics"],
    )

    print(f"Candidate: {candidate.name} | Target Role: {candidate.target_role}")
    print("Collecting live postings from Remotive + Arbeitnow...")

    report = collect_opportunities_for_candidate(
        candidate=candidate,
        limit_per_source=2,
    )

    print(f"\nKeywords Planned: {report.search_keywords_used}")
    print(f"Fetched Posts:    {report.fetched_count}")
    print(f"Extracted:        {report.extracted_count}")
    print(f"Newly Indexed:    {report.indexed_count}")
    print(f"Already Cached:   {report.skipped_existing}")
    print(f"Blocked/Failed:   {report.blocked_count} / {report.failed_count}")
    if report.source_errors:
        print(f"Source Warnings:  {report.source_errors}")

    print("\nCollected Opportunities:")
    for idx, opp in enumerate(report.collected_opportunities, 1):
        print(f"  {idx}. {opp.title} @ {opp.organization} ({opp.location})")
        print(f"     Skills: {opp.mandatory_skills}")
        print(f"     URL:    {opp.source_url}")

    print(f"\nTotal Opportunities in Persistent Vector DB: {default_vector_store.count()}")
    print("======================================================================")


if __name__ == "__main__":
    main()