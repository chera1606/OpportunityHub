import json
from types import SimpleNamespace

from google.genai import types

from src.collectors.pipeline import _PLAN_CACHE, plan_collection_for_candidate
from src.schemas.profile import CandidateProfile
from src.services.gemini_client import _config_for_model


def test_config_for_model_disables_thinking_for_gemini_25_flash_json():
    cfg = types.GenerateContentConfig(
        response_mime_type="application/json",
        temperature=0.0,
    )
    updated_25 = _config_for_model(cfg, "gemini-2.5-flash")
    assert updated_25.thinking_config is not None
    assert updated_25.thinking_config.thinking_budget == 0

    untouched_20 = _config_for_model(cfg, "gemini-2.0-flash")
    assert untouched_20.thinking_config is None


def test_plan_collection_for_candidate_caches_by_profile(monkeypatch):
    _PLAN_CACHE.clear()
    calls = 0

    def fake_generate(*args, **kwargs):
        nonlocal calls
        calls += 1
        return SimpleNamespace(
            text=json.dumps(
                {
                    "search_keywords": ["python", "backend"],
                    "remotive_categories": ["software-dev"],
                }
            )
        )

    monkeypatch.setattr("src.collectors.pipeline.get_gemini_client", lambda c=None: SimpleNamespace())
    monkeypatch.setattr("src.collectors.pipeline.generate_content_with_retry", fake_generate)

    profile = CandidateProfile(
        name="Test Student",
        skills=["Python", "FastAPI"],
        target_role="Backend Engineer",
        education_level="Undergraduate",
        graduation_year=2027,
    )

    first = plan_collection_for_candidate(profile, use_llm_planner=True)
    second = plan_collection_for_candidate(profile, use_llm_planner=True)
    assert calls == 1
    assert first.search_keywords == second.search_keywords == ["python", "backend"]


def test_prep_try_fetch_url_caches_page_results(monkeypatch):
    from src.services import prep_service

    prep_service._PREP_PAGE_CACHE.clear()
    fetch_calls = 0

    monkeypatch.setattr(prep_service, "validate_public_url", lambda url, resolver=None: url)

    def fake_fetch(url, http_client=None, resolver=None, timeout=6.0):
        nonlocal fetch_calls
        fetch_calls += 1
        return url, "Apply for Software Engineer Intern role. Why do you want to work here?", "Why here?", [],

    monkeypatch.setattr(prep_service, "_fetch_application_page", fake_fetch)

    first = prep_service._try_fetch_url("https://jobs.example.com/apply", None, None, use_cache=True)
    second = prep_service._try_fetch_url("https://jobs.example.com/apply", None, None, use_cache=True)
    assert fetch_calls == 1
    assert first == second
