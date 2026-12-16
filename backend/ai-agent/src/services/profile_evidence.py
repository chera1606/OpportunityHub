from src.schemas.profile import CandidateProfile


def build_candidate_evidence_context(
    c: CandidateProfile,
) -> tuple[str, list[str], list[str]]:
    """Builds structured confirmed evidence text, asset badges, and citation strings."""
    assets: list[str] = []
    citations: list[str] = []
    sections: list[str] = []

    if c.github_url:
        assets.append(f"GitHub: {c.github_url}")
    if c.linkedin_url:
        assets.append(f"LinkedIn: {c.linkedin_url}")
    if c.cv_summary:
        assets.append(f"CV/Resume ({c.cv_filename or 'Text provided'}): YES")

    if c.education_records:
        edu_lines: list[str] = []
        for edu in c.education_records[:5]:
            degree_part = (
                " in ".join(p for p in [edu.degree, edu.field_of_study] if p) or "Study"
            )
            yr_part = f", Graduation {edu.graduation_year}" if edu.graduation_year else ""
            gpa_part = f", GPA {edu.gpa}" if edu.gpa else ""
            line = f"- {degree_part} at {edu.institution}{yr_part}{gpa_part}"
            edu_lines.append(line)
            citations.append(f"Education: {degree_part} @ {edu.institution}")
        sections.append("STRUCTURED EDUCATION:\n" + "\n".join(edu_lines))

    if c.experience_records:
        exp_lines: list[str] = []
        for exp in c.experience_records[:8]:
            end_str = "Present" if exp.is_current else (exp.end_date or "?")
            dur_str = (
                f" ({exp.duration_months} mo)" if exp.duration_months is not None else ""
            )
            summary_str = f": {exp.summary}" if exp.summary else ""
            exp_lines.append(
                f"- [{exp.experience_type}] {exp.role} at {exp.organization} "
                f"({exp.start_date or '?'} -> {end_str}{dur_str}){summary_str}"
            )
            citations.append(
                f"Experience ({exp.experience_type}): {exp.role} @ {exp.organization}"
            )
        sections.append(
            "FORMAL WORK / INTERNSHIP EXPERIENCE "
            f"(Total years={c.experience_years if c.experience_years is not None else 'Not computed'}):\n"
            + "\n".join(exp_lines)
        )
    elif c.experience_years is not None:
        sections.append(f"STATED EXPERIENCE YEARS: {c.experience_years}")

    if c.project_records:
        proj_lines: list[str] = []
        for proj in c.project_records[:8]:
            tech = f" [Tech: {', '.join(proj.technologies)}]" if proj.technologies else ""
            url_str = f" ({proj.url})" if proj.url else ""
            desc_str = f": {proj.summary}" if proj.summary else ""
            proj_lines.append(f"- {proj.name}{url_str}{tech}{desc_str}")
            citations.append(f"Project (non-employment): {proj.name}")
        sections.append(
            "PROJECTS (Do NOT misrepresent as formal employment):\n"
            + "\n".join(proj_lines)
        )

    if c.languages:
        sections.append(f"LANGUAGES: {', '.join(c.languages)}")
    if c.certifications:
        sections.append(f"CERTIFICATIONS: {', '.join(c.certifications)}")
        for cert in c.certifications[:5]:
            citations.append(f"Certification: {cert}")
    if c.achievements:
        sections.append(
            "ACHIEVEMENTS:\n" + "\n".join(f"- {a}" for a in c.achievements[:6])
        )

    if c.work_authorizations:
        wa_lines = [
            f"- {w.region}: {w.authorization_type} (requires_sponsorship={w.requires_sponsorship})"
            for w in c.work_authorizations
        ]
        sections.append("DECLARED WORK AUTHORIZATIONS:\n" + "\n".join(wa_lines))

    return "\n\n".join(sections), assets, citations
