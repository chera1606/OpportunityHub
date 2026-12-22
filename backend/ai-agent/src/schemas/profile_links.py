from typing import Optional
from pydantic import BaseModel, Field

from src.schemas.profile import CandidateProfile


class ProfileLinksAnalyzeRequest(BaseModel):
    github_url: Optional[str] = Field(
        default=None,
        description="Public GitHub profile URL (e.g. https://github.com/octocat).",
    )
    linkedin_url: Optional[str] = Field(
        default=None,
        description="Public LinkedIn profile URL (e.g. https://www.linkedin.com/in/username).",
    )
    linkedin_text: Optional[str] = Field(
        default=None,
        description="Optional pasted LinkedIn profile text (About, Experience, Skills) used when LinkedIn blocks automated scraping.",
    )
    candidate: Optional[CandidateProfile] = Field(
        default=None,
        description="Optional current candidate profile for gap comparison.",
    )


class ExtractedRepoProject(BaseModel):
    name: str
    description: Optional[str] = None
    language: Optional[str] = None
    stars: int = 0
    url: Optional[str] = None
    topics: list[str] = Field(default_factory=list)


class SourceProfileBreakdown(BaseModel):
    headline: Optional[str] = None
    summary: str
    skills: list[str] = Field(default_factory=list)
    highlights: list[str] = Field(default_factory=list)


class ProfileLinksAnalysisResult(BaseModel):
    github_username: Optional[str] = None
    github_analyzed: bool = False
    linkedin_analyzed: bool = False
    headline: Optional[str] = None
    summary: str
    extracted_skills: list[str] = Field(default_factory=list)
    top_projects: list[ExtractedRepoProject] = Field(default_factory=list)
    strengths: list[str] = Field(default_factory=list)
    gaps_and_suggestions: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    github_breakdown: Optional[SourceProfileBreakdown] = None
    linkedin_breakdown: Optional[SourceProfileBreakdown] = None
