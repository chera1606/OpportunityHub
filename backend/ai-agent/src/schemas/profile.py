from typing import Optional
from pydantic import BaseModel, Field


class CandidateProfile(BaseModel):
    """Represents a student or graduate applicant."""

    name: str = Field(description="Full name of the candidate")
    email: Optional[str] = Field(
        default=None, description="Candidate email address for application forms"
    )
    location: Optional[str] = Field(
        default=None, description="Current city/country (e.g. 'Addis Ababa, Ethiopia')"
    )
    graduation_year: int = Field(
        description="Expected or actual year of graduation (e.g. 2028)"
    )
    skills: list[str] = Field(
        default_factory=list, description="Technical skills and tools"
    )
    education_level: str = Field(
        default="Undergraduate",
        description="Degree level (e.g. Undergraduate, Master's, Graduate)",
    )
    target_role: Optional[str] = Field(
        default=None,
        description="Target career role or field (e.g. 'Video Editor', 'Full Stack Developer')",
    )
    github_url: Optional[str] = Field(
        default=None, description="Optional public GitHub profile URL"
    )
    linkedin_url: Optional[str] = Field(
        default=None, description="Optional public LinkedIn profile URL"
    )
    cv_filename: Optional[str] = Field(
        default=None, description="Optional uploaded CV filename"
    )
    cv_summary: Optional[str] = Field(
        default=None,
        description="Optional CV text, coursework, or project bullets supplied by the student",
    )
