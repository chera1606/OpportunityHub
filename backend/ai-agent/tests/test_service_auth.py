import pytest
from fastapi import HTTPException

from src.main import api_router, app
from src.security.service_auth import SERVICE_TOKEN_HEADER, verify_internal_service_token


def test_verify_token_accepts_matching_secret(monkeypatch):
    monkeypatch.setenv("AI_INTERNAL_SERVICE_TOKEN", "super-secret-token-123")
    monkeypatch.delenv("ENVIRONMENT", raising=False)

    verify_internal_service_token(x_internal_service_token="super-secret-token-123")


def test_verify_token_rejects_missing_or_wrong_secret(monkeypatch):
    monkeypatch.setenv("AI_INTERNAL_SERVICE_TOKEN", "super-secret-token-123")

    with pytest.raises(HTTPException) as missing_exc:
        verify_internal_service_token(x_internal_service_token=None)
    assert missing_exc.value.status_code == 401
    assert missing_exc.value.detail["rule"] == "UNAUTHORIZED_SERVICE"

    with pytest.raises(HTTPException) as wrong_exc:
        verify_internal_service_token(x_internal_service_token="wrong-token")
    assert wrong_exc.value.status_code == 401
    assert wrong_exc.value.detail["rule"] == "UNAUTHORIZED_SERVICE"


def test_verify_token_fails_closed_in_production_when_unset(monkeypatch):
    monkeypatch.delenv("AI_INTERNAL_SERVICE_TOKEN", raising=False)
    monkeypatch.setenv("ENVIRONMENT", "production")

    with pytest.raises(HTTPException) as exc:
        verify_internal_service_token(x_internal_service_token=None)
    assert exc.value.status_code == 503
    assert exc.value.detail["rule"] == "SERVICE_AUTH_NOT_CONFIGURED"


def test_all_api_v1_routes_have_service_auth_dependency_while_health_is_public():
    health_routes = [r for r in app.routes if getattr(r, "path", None) == "/health"]
    assert len(health_routes) == 1
    assert not getattr(health_routes[0], "dependencies", [])

    router_deps = [dep.dependency for dep in api_router.dependencies]
    assert verify_internal_service_token in router_deps, (
        f"api_router is missing {SERVICE_TOKEN_HEADER} protection"
    )

    openapi_paths = set(app.openapi().get("paths", {}).keys())
    v1_openapi_paths = {p for p in openapi_paths if p.startswith("/api/v1/")}
    router_paths = {r.path for r in api_router.routes if getattr(r, "path", None)}
    assert len(v1_openapi_paths) > 0
    assert v1_openapi_paths == router_paths
