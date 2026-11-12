from pydantic import BaseModel, Field

class CandidateProfile(BaseModel):
    """Represents a student or graduate applicant."""
    name: str = Field(description="Full name of the candidate")
    graduation_year: int = Field(description="Expected or actual year of graduation (e.g. 2028)")
    skills: list[str] = Field(default_factory=list, description="Technical skills and tools")
    education_level: str = Field(default="Undergraduate", description="Degree level (e.g. Undergraduate, Master's, Graduate)")