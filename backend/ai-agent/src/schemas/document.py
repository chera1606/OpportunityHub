import os
from typing import Literal, Optional
from pydantic import BaseModel, Field

ExperienceType = Literal[
    "full_time",
    "part_time",
    "internship",
    "freelance",
    "volunteer",
    "research",
]
ExtractionConfidenceLabel = Literal["high", "medium", "low"]
DocumentKind = Literal["cv", "transcript", "certificate", "other"]


class EducationRecord(BaseModel):
    """Structured academic history entry extracted from a student CV or transcript."""

    institution: str = Field(description="University, college, or school name")
    degree: Optional[str] = Field(
        default=None, description="Degree or credential name (e.g. 'B.Sc.', 'Master of Science')"
    )
    field_of_study: Optional[str] = Field(
        default=None, description="Major or academic discipline (e.g. 'Computer Science')"
    )
    graduation_year: Optional[int] = Field(
        default=None, description="Expected or completed graduation year as integer if stated"
    )
    start_date: Optional[str] = Field(default=None, description="Start date YYYY-MM or YYYY if stated")
    end_date: Optional[str] = Field(default=None, description="End date YYYY-MM or YYYY if stated")
    gpa: Optional[str] = Field(default=None, description="Explicit GPA/grade string if stated")
    evidence_snippet: str = Field(default="", description="Verbatim quote supporting this record")
    page_number: Optional[int] = Field(default=None, ge=1)
    confidence: ExtractionConfidenceLabel = Field(default="medium")


class ExperienceRecord(BaseModel):
    """Individual employment, internship, research, or volunteer record with deterministic duration."""

    role: str = Field(description="Job title or role held")
    organization: str = Field(description="Employer, lab, or organization name")
    experience_type: ExperienceType = Field(
        default="internship",
        description="Employment classification; student projects belong in ProjectRecord instead",
    )
    start_date: Optional[str] = Field(
        default=None, description="Normalized start date YYYY-MM (or YYYY) if stated"
    )
    end_date: Optional[str] = Field(
        default=None, description="Normalized end date YYYY-MM (or YYYY), None if current or unstated"
    )
    is_current: bool = Field(default=False, description="True if stated as Present / Current / Ongoing")
    duration_months: Optional[float] = Field(
        default=None,
        ge=0.0,
        description="Deterministically computed duration in months when dates are parseable",
    )
    summary: Optional[str] = Field(default=None, description="Concise factual summary of work performed")
    evidence_snippet: str = Field(default="", description="Verbatim quote from document")
    page_number: Optional[int] = Field(default=None, ge=1)
    confidence: ExtractionConfidenceLabel = Field(default="medium")


class ProjectRecord(BaseModel):
    """Academic, personal, or hackathon project (kept separate from employment experience)."""

    name: str = Field(description="Project name or title")
    url: Optional[str] = Field(default=None, description="Project repository or demo URL if stated")
    summary: Optional[str] = Field(default=None, description="Brief description of what was built")
    technologies: list[str] = Field(default_factory=list, description="Tools or technologies mentioned")
    start_date: Optional[str] = Field(default=None)
    end_date: Optional[str] = Field(default=None)
    evidence_snippet: str = Field(default="", description="Verbatim quote from document")
    page_number: Optional[int] = Field(default=None, ge=1)
    confidence: ExtractionConfidenceLabel = Field(default="medium")


class LanguageRecord(BaseModel):
    """Spoken/written language and stated proficiency extracted from document."""

    language: str = Field(description="Language name (e.g. 'English', 'Amharic')")
    proficiency: Optional[str] = Field(
        default=None, description="Stated proficiency (e.g. 'Native', 'Fluent', 'C1', 'Intermediate')"
    )
    evidence_snippet: str = Field(default="", description="Verbatim quote from document")
    page_number: Optional[int] = Field(default=None, ge=1)
    confidence: ExtractionConfidenceLabel = Field(default="medium")


class ExtractedEvidenceItem(BaseModel):
    """Single scalar or list attribute extracted with provenance snippet."""

    value: str = Field(description="Normalized extracted value (e.g. 'Python', 'AWS Certified')")
    evidence_snippet: str = Field(default="", description="Verbatim supporting excerpt")
    page_number: Optional[int] = Field(default=None, ge=1)
    confidence: ExtractionConfidenceLabel = Field(default="medium")


class ExtractedDocumentProfile(BaseModel):
    """Structured profile suggestions extracted by Gemini + deterministic checks from an uploaded CV/document."""

    schema_version: str = Field(default="cv-extract-v1")
    extraction_model: str = Field(
        default_factory=lambda: os.getenv("GEMINI_PRIMARY_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
    )
    document_kind: DocumentKind = Field(default="cv")
    page_count: int = Field(default=1, ge=1)
    extracted_text_chars: int = Field(default=0, ge=0)
    ocr_used: bool = Field(default=False)
    warnings: list[str] = Field(default_factory=list)

    graduation_year: Optional[ExtractedEvidenceItem] = Field(default=None)
    education_level: Optional[ExtractedEvidenceItem] = Field(default=None)
    target_role: Optional[ExtractedEvidenceItem] = Field(default=None)
    location: Optional[ExtractedEvidenceItem] = Field(default=None)

    education_records: list[EducationRecord] = Field(default_factory=list)
    experience_records: list[ExperienceRecord] = Field(default_factory=list)
    project_records: list[ProjectRecord] = Field(default_factory=list)
    skills: list[ExtractedEvidenceItem] = Field(default_factory=list)
    languages: list[LanguageRecord] = Field(default_factory=list)
    certifications: list[ExtractedEvidenceItem] = Field(default_factory=list)
    achievements: list[ExtractedEvidenceItem] = Field(default_factory=list)

    computed_total_experience_months: float = Field(default=0.0, ge=0.0)
    computed_experience_years: float = Field(default=0.0, ge=0.0)
