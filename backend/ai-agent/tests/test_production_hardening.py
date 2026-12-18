from pathlib import Path

from src.main import _internal_error, build_fastapi_kwargs, check_readiness
from src.observability.logging_config import request_id_var
from src.vectorstore.opportunity_store import OpportunityVectorStore


def test_build_fastapi_kwargs_disables_docs_in_production():
    dev_cfg = build_fastapi_kwargs(is_prod=False)
    assert dev_cfg["docs_url"] == "/docs"
    assert dev_cfg["openapi_url"] == "/openapi.json"

    prod_cfg = build_fastapi_kwargs(is_prod=True)
    assert prod_cfg["docs_url"] is None
    assert prod_cfg["redoc_url"] is None
    assert prod_cfg["openapi_url"] is None


def test_internal_error_masks_exception_details_in_production(monkeypatch):
    token = request_id_var.set("req-abc123")
    try:
        monkeypatch.setenv("ENVIRONMENT", "production")
        exc = _internal_error("Collection", RuntimeError("secret postgres://user:pw@host"))
        assert exc.status_code == 500
        assert isinstance(exc.detail, dict)
        assert exc.detail["rule"] == "INTERNAL_ERROR"
        assert exc.detail["request_id"] == "req-abc123"
        assert "postgres://" not in str(exc.detail)
    finally:
        request_id_var.reset(token)


def test_vector_store_ping_and_readiness(tmp_path: Path, monkeypatch):
    store = OpportunityVectorStore(db_path=tmp_path / "test.db")
    assert store.ping() is True

    monkeypatch.setattr("src.main.default_vector_store", store)
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    status_missing_key, payload_missing = check_readiness()
    assert status_missing_key == 503
    assert payload_missing["database"] == "ok"
    assert payload_missing["gemini_configured"] is False

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    status_ok, payload_ok = check_readiness()
    assert status_ok == 200
    assert payload_ok["status"] == "ready"
