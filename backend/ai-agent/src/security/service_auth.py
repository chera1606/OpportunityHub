import hmac
import os
from typing import Optional
import warnings

from fastapi import Header, HTTPException

SERVICE_TOKEN_HEADER = "X-Internal-Service-Token"
_DEV_WARNING_EMITTED = False


def _is_production_env() -> bool:
    for var_name in ("ENVIRONMENT", "APP_ENV", "ENV", "NODE_ENV"):
        if os.getenv(var_name, "").strip().lower() == "production":
            return True
    return False


def verify_internal_service_token(
    x_internal_service_token: Optional[str] = Header(
        default=None, alias=SERVICE_TOKEN_HEADER
    ),
) -> None:
    """
    Validates that internal /api/v1/* requests originate from a trusted caller (e.g. Next.js BFF)
    holding the shared AI_INTERNAL_SERVICE_TOKEN secret.
    """
    global _DEV_WARNING_EMITTED
    expected = (os.getenv("AI_INTERNAL_SERVICE_TOKEN") or "").strip()

    if not expected:
        if _is_production_env():
            raise HTTPException(
                status_code=503,
                detail={
                    "rule": "SERVICE_AUTH_NOT_CONFIGURED",
                    "message": "Internal service authentication is not configured.",
                },
            )
        if not _DEV_WARNING_EMITTED:
            warnings.warn(
                "AI_INTERNAL_SERVICE_TOKEN is not set; allowing unauthenticated /api/v1/* calls in non-production mode.",
                RuntimeWarning,
                stacklevel=2,
            )
            _DEV_WARNING_EMITTED = True
        return

    provided = (x_internal_service_token or "").strip()
    if not provided or not hmac.compare_digest(
        provided.encode("utf-8"), expected.encode("utf-8")
    ):
        raise HTTPException(
            status_code=401,
            detail={
                "rule": "UNAUTHORIZED_SERVICE",
                "message": "Invalid or missing internal service token.",
            },
        )
