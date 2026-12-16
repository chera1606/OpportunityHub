# Engineering & Learning Roadmap — OpportunityHub

**Architecture:** 2-Tier Web App + Mobile/Bot-Ready BFF (`frontend/web`) + Internal AI Microservice (`backend/ai-agent`)  
**Current Release Target:** `v1.0.0`

---

## Completed Milestones (v1.0.0)

### Phase 0: Foundation & Professional Documentation
- [x] Create and configure clean Git repository (`OpportunityHub`) with `main` / `dev` / short-lived `feat/*` workflow.
- [x] Configure `.gitignore` for Python, Node.js, `.env*`, and SQLite database artifacts.
- [x] Establish PRD, System Design, AI Agent Design, and Git Workflow docs.

### Phase 1: Python Environment & Gemini SDK Setup (`backend/ai-agent`)
- [x] Initialize `backend/ai-agent/` directory structure and Python 3.13 `.venv`.
- [x] Configure `google-genai` SDK and `.env` credential isolation.

### Phase 2: Schema Engineering & Structured Extraction
- [x] Implement `OpportunitySchema`, `CandidateProfile`, `AssessmentResult`, `DiscoveryResult`, and `ChatResponse` Pydantic v2 models.
- [x] Build zero-shot structured extraction from unstructured job/scholarship text.

### Phase 3: Deterministic Tools & Vector Search
- [x] Implement deterministic `verify_deadline` and `check_student_eligibility` tools.
- [x] Build persistent SQLite vector store (`gemini-embedding-001`, SHA-256 deduplication, SQL pre-filtering).

### Phase 4: ReAct Agent Loop & Conversational Memory
- [x] Implement ReAct tool orchestration with loop limits (`maximum_remote_calls=8`) and full `AgentExecutionTrace` recording.
- [x] Add sliding-window `SessionStore` for multi-turn career conversations.

### Phase 5: Grounding, Guardrails, Collectors & Evaluations
- [x] Implement OWASP prompt-injection guardrails (`GuardrailViolation` -> HTTP `400`).
- [x] Build profile-driven opportunity collector (`RemotiveSource`, `ArbeitnowSource`, `RssFeedSource`, Gemini keyword expansion).
- [x] Verify deterministic `pytest` unit/API suite and live `run_evals.py` cases.

### Phase 6: Internal FastAPI Service (`backend/ai-agent`)
- [x] Expose `/health`, `/api/v1/extract`, `/api/v1/assess`, `/api/v1/discover`, `/api/v1/chat`, `/api/v1/chat/{session_id}`, `/api/v1/opportunities/ingest`, `/api/v1/collect`, and `/api/v1/opportunities`.

### Phase 7: 2-Tier Web App & Mobile-Ready BFF (`frontend/web`)
- [x] Scaffold Next.js 16 (App Router, TypeScript, Tailwind CSS v4) + Prisma SQLite (`User`, `AuthSession`, `CandidateProfile`, `JobSource`, `SavedOpportunity`, `ChatSession`).
- [x] Build server-only typed FastAPI gateway (`lib/ai-client.ts`) and Prisma singleton (`lib/prisma.ts`).
- [x] Implement `scrypt` password hashing and dual `HttpOnly` cookie + `Bearer` token authentication (`/api/auth/*`).
- [x] Implement candidate profile, customizable job sources, SSRF-safe URL/post analyzer, opportunity collection/discovery, pipeline tracker (`Discovered` -> `Ready` -> `Submitted`), and multi-turn chat services + JSON Route Handlers (`/api/*`).
- [x] Add Vitest unit test suite covering auth primitives, FastAPI error/timeout handling, source validation, profile mapping, pipeline tenant isolation, and chat guardrail behavior.
- [x] Build Next.js App Router UI with a collapsible left sidebar shell, slide-over job details drawer, landing (`/`), login/register (`/login`), profile editor (`/profile`), discovery & URL analyzer dashboard (`/dashboard`), job sources manager (`/sources`), pipeline board (`/pipeline`), and AI chat with tool trace viewer (`/chat`).

### Phase 8: Production Eligibility Engine & Profile Evidence Verification
- [x] Implement 3-tier deterministic eligibility engine (`NOT_ELIGIBLE > NEEDS_REVIEW > POTENTIALLY_ELIGIBLE > ELIGIBLE`), explainable Fit scoring, canonical opportunity IDs, and persisted `Show anyway` override audit history.
- [x] Implement private PDF/DOCX CV upload & parsing (`PyMuPDF`, `python-docx`), Gemini structured suggestion extraction with prompt-injection guards, conflict detection, and attribute-level Profile Verification Center (`user_provided`, `document_extracted`, `user_confirmed`, `verified`, `rejected`).
- [x] Implement Step 5A evidence-grounded Application Prep (`/api/v1/prepare`), forwarding confirmed education/experience/project/certification/work-authorization evidence and latest `EligibilityAssessmentRecord` snapshots to surface deterministic Eligibility Pre-Flight banners and `evidence_citations` in the Pipeline UI.
- [x] Implement Step 5B evidence-grounded AI Career Chat (`/api/v1/chat`), injecting confirmed CV/profile evidence and saved pipeline + eligibility snapshots into `SessionStore` and the ReAct advisor's system prompt.

---

## Future Roadmap (Post-v1.0.0)

- [ ] Migrate Prisma datasource from local SQLite to managed PostgreSQL.
- [ ] Build React Native / Flutter mobile client consuming `/api/*` via `Authorization: Bearer <token>`.
- [ ] Build Telegram Bot client consuming `/api/*` via `Authorization: Bearer <token>`.
- [ ] Add Redis rate-limiting on authentication and AI generation routes and end-to-end Playwright CI checks.
