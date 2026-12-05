from pydantic import BaseModel, Field
from typing import Optional
from enum import Enum


class OpportunityType(str, Enum):
    INTERNSHIP = "internship"
    SCHOLARSHIP = "scholarship"
    FELLOWSHIP = "fellowship"
    JOB = "job"


class OpportunitySchema(BaseModel):
    title: str = Field(description="The job or scholarship title")
    organization: str = Field(description="The company, university, or organization offering it")
    opportunity_type: OpportunityType = Field(description="Type of opportunity")
    deadline: Optional[str] = Field(description="Application deadline in YYYY-MM-DD format if mentioned, else None")
    is_remote: bool = Field(description="True if remote work is allowed, False otherwise")
    location: str = Field(description="City/Country or 'Remote'")
    mandatory_skills: list[str] = Field(description="List of required non-negotiable skills")
    target_graduation_years: list[int] = Field(
        default_factory=list,
        description="Explicit list of eligible graduation years as integers (e.g. [2027, 2028]). Empty if any year is allowed."
    )
    source_url: Optional[str] = Field(
        default=None,
        description="Direct URL to the original opportunity posting"
    )
    source_name: Optional[str] = Field(
        default=None,
        description="Origin source identifier (e.g. 'remotive', 'arbeitnow', 'themuse', 'remoteok', 'rss', 'url', 'pasted-text')"
    )
    description_summary: Optional[str] = Field(
        default=None,
        description="Cleaned plain-text summary of the role responsibilities and requirements"
    )