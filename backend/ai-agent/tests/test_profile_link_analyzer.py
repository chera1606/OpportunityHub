import json
from types import SimpleNamespace

import httpx
import pytest

from src.guardrails.safety import GuardrailViolation
from src.schemas.profile_links import (
    ProfileLinksAnalysisResult,
    ProfileLinksAnalyzeRequest,
)
from src.services.profile_link_analyzer import (
    analyze_github_and_linkedin,
    extract_github_username,
    fetch_github_profile_summary,
)


def test_extract_github_username_valid_and_invalid():
    assert extract_github_username("https://github.com/octocat") == "octocat"
    assert extract_github_username("github.com/ada-lovelace/projects") == "ada-lovelace"

    with pytest.raises(GuardrailViolation) as exc_info:
        extract_github_username("https://gitlab.com/octocat")
    assert exc_info.value.rule == "INVALID_GITHUB_URL"

    with pytest.raises(GuardrailViolation) as exc_reserved:
        extract_github_username("https://github.com/settings")
    assert exc_reserved.value.rule == "INVALID_GITHUB_URL"


def test_fetch_github_profile_summary_parses_user_and_repos():
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/users/octocat":
            return httpx.Response(
                200,
                json={
                    "login": "octocat",
                    "name": "The Octocat",
                    "bio": "Building open source tools",
                    "public_repos": 8,
                    "followers": 100,
                },
            )
        if request.url.path == "/users/octocat/repos":
            return httpx.Response(
                200,
                json=[
                    {
                        "name": "opportunity-cli",
                        "description": "CLI for job matching",
                        "language": "Python",
                        "stargazers_count": 42,
                        "html_url": "https://github.com/octocat/opportunity-cli",
                        "topics": ["python", "fastapi"],
                        "fork": False,
                    },
                    {
                        "name": "forked-demo",
                        "description": "Fork",
                        "language": "JavaScript",
                        "stargazers_count": 1,
                        "html_url": "https://github.com/octocat/forked-demo",
                        "topics": [],
                        "fork": True,
                    },
                ],
            )
        return httpx.Response(404)

    http_client = httpx.Client(transport=httpx.MockTransport(handler))
    summary = fetch_github_profile_summary(
        "https://github.com/octocat", client=http_client
    )

    assert summary["username"] == "octocat"
    assert summary["languages"] == ["Python"]
    assert len(summary["repos"]) == 1
    assert summary["repos"][0]["name"] == "opportunity-cli"
    assert summary["repos"][0]["stars"] == 42


def test_analyze_github_and_linkedin_handles_linkedin_block_with_github_fallback(
    monkeypatch,
):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/users/octocat":
            return httpx.Response(
                200,
                json={
                    "login": "octocat",
                    "name": "The Octocat",
                    "bio": "Python & Next.js developer",
                    "public_repos": 3,
                    "followers": 12,
                },
            )
        if request.url.path == "/users/octocat/repos":
            return httpx.Response(
                200,
                json=[
                    {
                        "name": "ai-matcher",
                        "description": "FastAPI + Gemini service",
                        "language": "Python",
                        "stargazers_count": 15,
                        "html_url": "https://github.com/octocat/ai-matcher",
                        "topics": ["ai", "fastapi"],
                        "fork": False,
                    }
                ],
            )
        return httpx.Response(404)

    http_client = httpx.Client(transport=httpx.MockTransport(handler))

    def fake_fetch_webpage(url: str, client=None):
        raise GuardrailViolation("ACCESS_BLOCKED", "LinkedIn requires sign-in.")

    monkeypatch.setattr(
        "src.services.profile_link_analyzer.fetch_public_webpage_text",
        fake_fetch_webpage,
    )

    fake_result = ProfileLinksAnalysisResult(
        github_username="octocat",
        github_analyzed=True,
        linkedin_analyzed=False,
        headline="AI & Backend Developer",
        summary="Strong Python and FastAPI repository focus.",
        extracted_skills=["Python", "FastAPI"],
        top_projects=[],
        strengths=["Clean API project structure"],
        gaps_and_suggestions=["Add automated tests to repositories"],
        warnings=[],
    )

    monkeypatch.setattr(
        "src.services.profile_link_analyzer.get_gemini_client",
        lambda client=None: SimpleNamespace(),
    )
    monkeypatch.setattr(
        "src.services.profile_link_analyzer.generate_content_with_retry",
        lambda *args, **kwargs: SimpleNamespace(
            text=json.dumps(fake_result.model_dump())
        ),
    )

    result = analyze_github_and_linkedin(
        ProfileLinksAnalyzeRequest(
            github_url="https://github.com/octocat",
            linkedin_url="https://www.linkedin.com/in/octocat",
        ),
        http_client=http_client,
    )

    assert result.github_analyzed is True
    assert result.linkedin_analyzed is False
    assert result.github_username == "octocat"
    assert "Python" in result.extracted_skills
    assert len(result.top_projects) == 1
    assert any("LinkedIn blocked" in w for w in result.warnings)


def test_analyze_github_and_linkedin_supports_pasted_linkedin_text(monkeypatch):
    fake_result = ProfileLinksAnalysisResult(
        github_username=None,
        github_analyzed=False,
        linkedin_analyzed=True,
        headline="Software Engineering Intern Candidate",
        summary="Hands-on experience with TypeScript and Prisma.",
        extracted_skills=["TypeScript", "Prisma", "Next.js"],
        top_projects=[],
        strengths=["Built full-stack web applications"],
        gaps_and_suggestions=["Add quantified metrics to internship bullets"],
        warnings=[],
    )

    monkeypatch.setattr(
        "src.services.profile_link_analyzer.get_gemini_client",
        lambda client=None: SimpleNamespace(),
    )
    monkeypatch.setattr(
        "src.services.profile_link_analyzer.generate_content_with_retry",
        lambda *args, **kwargs: SimpleNamespace(
            text=json.dumps(fake_result.model_dump())
        ),
    )

    result = analyze_github_and_linkedin(
        ProfileLinksAnalyzeRequest(
            linkedin_text="Software Engineering Student experienced in Next.js, TypeScript, and Prisma."
        )
    )

    assert result.linkedin_analyzed is True
    assert result.github_analyzed is False
    assert "TypeScript" in result.extracted_skills
