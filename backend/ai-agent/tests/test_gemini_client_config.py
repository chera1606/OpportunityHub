from google.genai import types

import src.services.gemini_client as gc


def test_get_gemini_client_reuses_cached_client_with_default_timeout(monkeypatch):
    gc.clear_gemini_client_cache()
    created_calls: list[dict] = []

    class FakeClient:
        def __init__(self, **kwargs):
            created_calls.append(kwargs)

    monkeypatch.setattr(gc.genai, "Client", FakeClient)
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-1")
    monkeypatch.delenv("GEMINI_TIMEOUT_MS", raising=False)

    c1 = gc.get_gemini_client()
    c2 = gc.get_gemini_client()

    assert c1 is c2
    assert len(created_calls) == 1
    assert created_calls[0]["api_key"] == "test-key-1"
    assert isinstance(created_calls[0]["http_options"], types.HttpOptions)
    assert created_calls[0]["http_options"].timeout == gc.DEFAULT_GEMINI_TIMEOUT_MS


def test_get_gemini_client_respects_timeout_env_and_key_changes(monkeypatch):
    gc.clear_gemini_client_cache()
    created_calls: list[dict] = []

    class FakeClient:
        def __init__(self, **kwargs):
            created_calls.append(kwargs)

    monkeypatch.setattr(gc.genai, "Client", FakeClient)
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-a")
    monkeypatch.setenv("GEMINI_TIMEOUT_MS", "15000")
    ca = gc.get_gemini_client()

    monkeypatch.setenv("GEMINI_API_KEY", "test-key-b")
    cb = gc.get_gemini_client()

    assert ca is not cb
    assert len(created_calls) == 2
    assert created_calls[0]["http_options"].timeout == 15000
    assert created_calls[1]["api_key"] == "test-key-b"


def test_embed_content_with_retry_reads_embedding_model_from_env(monkeypatch):
    seen_models: list[str] = []

    class FakeModels:
        def embed_content(self, *, model: str, contents: str):
            seen_models.append(model)
            return {"ok": True}

    class FakeClient:
        models = FakeModels()

    monkeypatch.setenv("GEMINI_EMBEDDING_MODEL", "text-embedding-004")
    gc.embed_content_with_retry(FakeClient(), contents="hello")
    assert seen_models == ["text-embedding-004"]
