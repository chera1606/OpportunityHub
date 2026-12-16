from enum import Enum
import hashlib
from typing import Literal, Optional
from pydantic import BaseModel, Field, model_validator


class OpportunityType(str, Enum):
    INTERNSHIP = "internship"
    SCHOLARSHIP = "scholarship"
    FELLOWSHIP = "fellowship"
    JOB = "job"


RequirementTier = Literal["tier1_hard", "tier2_required", "tier3_preferred"]
RequirementCategory = Literal[
    "geography",
    "work_authorization",
    "residency",
    "graduation_year",
    "education_level",
    "employment_type",
    "deadline",
    "skill",
    "experience_years",
    "degree_or_certification",
    "language",
    "other",
]
RequirementImportance = Literal["mandatory", "preferred", "uncertain"]
ConfidenceLevel = Literal["high", "medium", "low"]


class ExtractedRequirement(BaseModel):
    """Single extracted requirement with supporting verbatim quote and uncertainty metadata."""

    id: str = Field(default="", description="Stable requirement identifier within the posting")
    text: str = Field(description="Normalized concise requirement text")
    category: RequirementCategory = Field(description="Structured requirement domain category")
    tier: RequirementTier = Field(
        description="tier1_hard (deal-breaker), tier2_required (mandatory qual), or tier3_preferred (bonus)"
    )
    importance: RequirementImportance = Field(
        description="Whether employer language marks this mandatory, preferred, or uncertain"
    )
    extracted_value: Optional[str] = Field(
        default=None,
        description="Parsed canonical value (e.g. 'US', 'Python', '3+ years', '2027')",
    )
    supporting_quote: str = Field(
        default="",
        description="Verbatim excerpt from original announcement supporting this requirement",
    )
    confidence: ConfidenceLevel = Field(
        default="medium",
        description="Extractor confidence calibrated against ambiguity in source text",
    )
    source_location: Optional[str] = Field(
        default=None,
        description="Section or field where extracted (e.g. 'Requirements paragraph 2', 'Location header')",
    )


def compute_legacy_id(organization: str, title: str) -> str:
    raw_key = f"{organization.strip().lower()}::{title.strip().lower()}"
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()[:16]


def compute_fingerprint_key(organization: str, title: str) -> str:
    return f"{organization.strip().lower()}::{title.strip().lower()}"


def compute_canonical_opportunity_id(
    organization: str,
    title: str,
    source_name: Optional[str] = None,
    external_id: Optional[str] = None,
    source_url: Optional[str] = None,
) -> str:
    """
    Computes a stable internal opportunity ID:
      1. source_name + external_id (strongest provider-backed key)
      2. canonical source_url (for direct URL/RSS postings without external_id)
      3. legacy org::title hash fallback
    """
    if source_name and external_id and external_id.strip():
        raw = f"src::{source_name.strip().lower()}::{external_id.strip()}"
        return f"opp_{hashlib.sha256(raw.encode('utf-8')).hexdigest()[:16]}"
    if source_url and source_url.strip():
        normalized_url = source_url.strip().rstrip("/")
        raw = f"url::{normalized_url}"
        return f"opp_{hashlib.sha256(raw.encode('utf-8')).hexdigest()[:16]}"
    return compute_legacy_id(organization, title)


class OpportunitySchema(BaseModel):
    title: str = Field(description="The job or scholarship title")
    organization: str = Field(description="The company, university, or organization offering it")
    opportunity_type: OpportunityType = Field(description="Type of opportunity")
    deadline: Optional[str] = Field(
        default=None,
        description="Application deadline in YYYY-MM-DD format if mentioned, else None",
    )
    is_remote: bool = Field(default=False, description="True if remote work is allowed, False otherwise")
    location: str = Field(default="", description="City/Country or 'Remote'")
    mandatory_skills: list[str] = Field(
        default_factory=list,
        description="List of required non-negotiable skills",
    )
    preferred_skills: list[str] = Field(
        default_factory=list,
        description="List of optional / nice-to-have skills",
    )
    target_graduation_years: list[int] = Field(
        default_factory=list,
        description="Explicit list of eligible graduation years as integers (e.g. [2027, 2028]). Empty if unrestricted.",
    )
    source_url: Optional[str] = Field(
        default=None,
        description="Direct URL to the original opportunity posting",
    )
    source_name: Optional[str] = Field(
        default=None,
        description="Origin source identifier (e.g. 'remotive', 'arbeitnow', 'themuse', 'remoteok', 'rss', 'url', 'pasted-text')",
    )
    description_summary: Optional[str] = Field(
        default=None,
        description="Cleaned plain-text summary of the role responsibilities and requirements",
    )

    # Stable Identity, Provenance & Schema Versioning
    opportunity_id: Optional[str] = Field(
        default=None,
        description="Stable internal opportunity identifier across updates",
    )
    external_id: Optional[str] = Field(
        default=None,
        description="Provider-specific job/posting ID if supplied by the source feed",
    )
    fingerprint_key: Optional[str] = Field(
        default=None,
        description="Normalized organization::title key for cross-source grouping",
    )
    published_at: Optional[str] = Field(
        default=None,
        description="Original publication timestamp (ISO-8601) from source feed when available",
    )
    extracted_at: Optional[str] = Field(
        default=None,
        description="ISO-8601 timestamp when AI extraction ran",
    )
    schema_version: int = Field(
        default=1,
        description="1 = legacy minimal record without Tier-1/2/3 extraction; 2 = structured eligibility extraction",
    )

    # Structured 3-Tier Qualification Fields (v2)
    requirements: list[ExtractedRequirement] = Field(
        default_factory=list,
        description="Full structured requirement list with tier, importance, verbatim quotes, and uncertainty",
    )
    eligible_countries: list[str] = Field(
        default_factory=list,
        description="Explicit allowed countries or regions (e.g. ['US', 'Canada'] or ['Worldwide'])",
    )
    excluded_countries: list[str] = Field(
        default_factory=list,
        description="Explicit excluded countries/regions if stated",
    )
    work_authorization_required: Optional[str] = Field(
        default=None,
        description="Explicit work authorization/citizenship requirement (e.g. 'US work authorization')",
    )
    sponsorship_offered: Optional[bool] = Field(
        default=None,
        description="True if visa sponsorship explicitly offered, False if explicitly denied, None if unstated",
    )
    residency_required: Optional[str] = Field(
        default=None,
        description="Explicit residency requirement (e.g. 'Must reside in EU')",
    )
    min_graduation_year: Optional[int] = Field(default=None)
    max_graduation_year: Optional[int] = Field(default=None)
    required_education_levels: list[str] = Field(
        default_factory=list,
        description="Required education levels (e.g. ['Undergraduate', \"Master's\"])",
    )
    employment_type: Optional[str] = Field(
        default=None,
        description="Employment schedule/type if restricted (e.g. 'full-time', 'part-time', 'internship')",
    )
    min_years_experience: Optional[float] = Field(
        default=None,
        description="Numeric minimum years of experience if mentioned",
    )
    experience_importance: Optional[RequirementImportance] = Field(
        default=None,
        description="Whether stated experience requirement is mandatory, preferred, or uncertain",
    )
    required_languages: list[str] = Field(default_factory=list)
    required_certifications: list[str] = Field(default_factory=list)
    extraction_warnings: list[str] = Field(
        default_factory=list,
        description="Ambiguities, missing evidence, or validation issues recorded during extraction",
    )
    extraction_failed: bool = Field(
        default=False,
        description="True if structured extraction failed or produced invalid ungrounded output",
    )

    @model_validator(mode="after")
    def _populate_identity_defaults(self) -> "OpportunitySchema":
        if not self.fingerprint_key:
            self.fingerprint_key = compute_fingerprint_key(self.organization, self.title)
        if not self.opportunity_id:
            self.opportunity_id = compute_canonical_opportunity_id(
                organization=self.organization,
                title=self.title,
                source_name=self.source_name,
                external_id=self.external_id,
                source_url=self.source_url,
            )
        return self
