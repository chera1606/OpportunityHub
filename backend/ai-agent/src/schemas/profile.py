from typing import Literal, Optional
from pydantic import BaseModel, Field

from src.schemas.document import EducationRecord, ExperienceRecord, ProjectRecord

ProfileVerificationStatus = Literal[
    "verified",
    "user_confirmed",
    "document_extracted",
    "user_provided",
    "missing",
]
WorkAuthType = Literal[
    "citizen_or_pr",
    "work_permit",
    "student_visa_work",
    "remote_contractor",
    "needs_sponsorship",
    "unknown",
]


class WorkAuthorizationRecord(BaseModel):
    """Explicit country/region work authorization details provided by the student."""

    region: str = Field(description="Country or region code/name (e.g. 'US', 'EU', 'ET', 'UK')")
    authorization_type: WorkAuthType = Field(
        default="unknown",
        description="Legal work authorization status in that region",
    )
    requires_sponsorship: Optional[bool] = Field(
        default=None,
        description="True if employer visa sponsorship is required, False if authorized without sponsorship, None if unknown",
    )
    verification_status: ProfileVerificationStatus = Field(default="user_provided")
    updated_at: Optional[str] = Field(default=None, description="ISO-8601 timestamp when last updated")


class ProfileFieldMetadata(BaseModel):
    """Per-field freshness, student confirmation, and independent verification metadata."""

    verification_status: ProfileVerificationStatus = Field(default="user_provided")
    updated_at: Optional[str] = Field(default=None, description="ISO-8601 timestamp of last field update")
    confirmed_at: Optional[str] = Field(
        default=None,
        description="ISO-8601 timestamp when student explicitly confirmed extracted suggestion",
    )
    verified_at: Optional[str] = Field(
        default=None,
        description="ISO-8601 timestamp of independent verification (never set by student self-confirm)",
    )
    verification_method: Optional[str] = Field(default=None)
    verifier: Optional[str] = Field(default=None)
    source_document_id: Optional[str] = Field(default=None)
    freshness_days: int = Field(
        default=180,
        ge=1,
        description="Threshold in days after which this field is considered outdated",
    )


class CandidateProfile(BaseModel):
    """Represents a student or graduate applicant with per-field freshness metadata."""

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
    experience_years: Optional[float] = Field(
        default=None,
        ge=0.0,
        description="Years of relevant professional or internship experience if provided",
    )
    work_authorizations: list[WorkAuthorizationRecord] = Field(
        default_factory=list,
        description="Explicit user-provided work authorizations by country/region; never inferred from location",
    )
    languages: list[str] = Field(
        default_factory=list,
        description="Languages spoken/written (e.g. ['English', 'Amharic'])",
    )
    certifications: list[str] = Field(
        default_factory=list,
        description="Verified or user-listed certifications",
    )
    education_records: list[EducationRecord] = Field(
        default_factory=list,
        description="Structured education records (confirmed or user-supplied)",
    )
    experience_records: list[ExperienceRecord] = Field(
        default_factory=list,
        description="Structured professional/internship experience records",
    )
    project_records: list[ProjectRecord] = Field(
        default_factory=list,
        description="Academic or personal projects (kept distinct from formal employment)",
    )
    achievements: list[str] = Field(
        default_factory=list,
        description="Confirmed or user-listed honors, awards, and achievements",
    )
    field_metadata: dict[str, ProfileFieldMetadata] = Field(
        default_factory=dict,
        description="Per-field freshness and verification timestamps keyed by profile field name",
    )
    profile_updated_at: Optional[str] = Field(
        default=None,
        description="Fallback profile-wide update ISO timestamp when per-field metadata is absent",
    )
