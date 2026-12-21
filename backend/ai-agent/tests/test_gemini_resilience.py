from src.services.gemini_client import (
    DEFAULT_FALLBACK_MODELS,
    RetryPolicy,
    _execute_with_retry_and_fallback,
    _get_gemini_semaphore,
    clear_gemini_client_cache,
)


def test_default_fallback_chain_has_multiple_stable_models(monkeypatch):
    monkeypatch.delenv("GEMINI_PRIMARY_MODEL", raising=False)
    monkeypatch.delenv("GEMINI_FALLBACK_MODELS", raising=False)
    monkeypatch.delenv("LLM_PRIMARY_MODEL", raising=False)
    monkeypatch.delenv("LLM_FALLBACK_MODELS", raising=False)
    monkeypatch.setenv("LLM_AUTO_PROVIDER_FALLBACK", "false")
    policy = RetryPolicy.from_env()
    assert policy.primary_model == "gemini-2.5-flash"
    assert "gemini-2.5-flash-lite" in policy.fallback_models
    assert "gemini-2.0-flash" in policy.fallback_models
    assert policy.fallback_models == DEFAULT_FALLBACK_MODELS


def test_fallback_succeeds_when_primary_reports_high_demand():
    clear_gemini_client_cache()
    tried: list[str] = []

    def op(model_name: str) -> str:
        tried.append(model_name)
        if model_name == "gemini-2.5-flash":
            raise RuntimeError("503 UNAVAILABLE: currently experiencing high demand")
        return f"ok:{model_name}"

    res = _execute_with_retry_and_fallback(
        op,
        policy=RetryPolicy(
            primary_model="gemini-2.5-flash",
            fallback_models=("gemini-2.5-flash-lite", "gemini-2.0-flash"),
            max_retries=1,
            base_delay_seconds=0.0,
            max_delay_seconds=0.0,
        ),
    )
    assert res == "ok:gemini-2.5-flash-lite"
    assert tried == ["gemini-2.5-flash", "gemini-2.5-flash-lite"]


def test_gemini_semaphore_respects_env(monkeypatch):
    monkeypatch.setenv("GEMINI_MAX_CONCURRENCY", "3")
    sem = _get_gemini_semaphore()
    assert sem._initial_value == 3
