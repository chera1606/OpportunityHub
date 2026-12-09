# Production Hardening Log — OpportunityHub

Tracks every security, reliability, performance, and quality hardening change applied in Phase 2.

| Finding | Date | What Changed | Why | How Verified | Lesson Learned |
|---|---|---|---|---|---|
| **F-01** | 2026-12-09 | Added `verify_internal_service_token` (`hmac.compare_digest`) in `backend/ai-agent/src/security/service_auth.py`, applied via `APIRouter(prefix="/api/v1")` in `src/main.py` (keeping `/health` public), and attached `X-Internal-Service-Token` in `frontend/web/lib/ai-client.ts`. Documented `AI_INTERNAL_SERVICE_TOKEN` in `.env.example` files. | Prevent unauthenticated callers from hitting FastAPI directly to burn Gemini quota, read private user opportunities, or clear chat sessions. | `test_service_auth.py` (4 passed), offline `pytest` (44 passed), `tsc --noEmit` (0 errors), `eslint` (0 errors), `vitest` (107 passed). | Never trust network location alone; authenticate internal service boundaries with constant-time comparison and fail closed in production. |
