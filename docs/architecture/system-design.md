# System Design Document — OpportunityHub

**Version:** 1.0.0  
**Status:** Production Baseline (2-Tier Web + Mobile/Bot-Ready BFF)

---

## 1. System Goals & Architectural Philosophy

OpportunityHub is built as a **2-Tier Architecture** with strict boundary enforcement and future client portability (Web, Mobile, and Telegram Bot):

1. **Clear Separation of Concerns:**
   * User authentication, candidate profiles, application pipeline persistence, and client-facing JSON REST APIs are owned by **`frontend/web` (Next.js App Router BFF + Prisma)**.
   * AI-specific workflows (LLM calls, structured extraction, ReAct agent loops, semantic embeddings, and live feed collection) are isolated in **`backend/ai-agent` (Python + FastAPI)**.
2. **Mobile & Telegram-Ready BFF (No Server-Action Lock-In):**
   * Core business logic lives in reusable server modules (`frontend/web/lib/services/*`) exposed via standard **JSON Route Handlers (`/api/*`)**, never locked inside Next.js Server Actions.
   * Authentication supports both `HttpOnly` cookies (Web) and `Authorization: Bearer <token>` headers (Mobile / Telegram) backed by the same `AuthSession` table.
3. **Deterministic Rules Over LLM Intuition:**
   * Critical checks (deadline expiration, graduation year eligibility, required skill matching, access control, password/token hashing) execute in deterministic TypeScript or Python code.
   * LLMs handle unstructured extraction, search query expansion, and grounded natural-language reasoning.
4. **Internal AI Boundary & Data Isolation:**
   * Browsers, mobile clients, and bots **never** talk directly to `backend/ai-agent` (`:8000`). All traffic flows through Next.js `/api/*` so authentication, input checks, and tenant isolation run before touching LLM endpoints.
   * `backend/ai-agent` never queries the user/application database (`frontend/web/prisma/dev.db`); it receives scoped `CandidateProfile` payloads from the BFF.

---

## 2. High-Level Component Topology

```text
+-------------------------------------------------------------------+
|                         Client Channels                           |
|   Web Browser (Cookies)  |  Mobile App (Bearer)  |  Telegram Bot  |
+---------------------------------+---------------------------------+
                                  | HTTPS / JSON (/api/*)
                                  v
+-------------------------------------------------------------------+
|             Tier 1: frontend/web (Next.js 16 BFF + UI)            |
|  - App Router UI: /, /login, /dashboard, /sources, /pipeline,     |
|                   /chat, /profile (Collapsible Left Sidebar)      |
|  - JSON REST API: /api/auth/*, /api/profile/*, /api/sources/*,     |
|                   /api/opportunities/*, /api/chat/*               |
|  - Domain Services: lib/services/* (scrypt + SHA-256 sessions)    |
|  - Private Document Storage: frontend/web/storage/documents/      |
|  - Persistence: Prisma ORM -> SQLite (dev.db)                     |
+---------------------------------+---------------------------------+
                                  | Internal Loopback HTTP (AI_AGENT_URL)
                                  | http://127.0.0.1:8000/api/v1/*
                                  v
+-------------------------------------------------------------------+
|          Tier 2: backend/ai-agent (Python + FastAPI)              |
|  - Endpoints: /health, /extract, /assess, /discover, /chat,       |
|               /analyze, /sources, /opportunities/ingest,          |
|               /collect, /opportunities, /prepare,                 |
|               /documents/extract                                  |
|  - Gemini LLM + Structured Pydantic v2 Extraction                 |
|  - SSRF-Safe URL & Post Analyzer (url_analyzer.py)                |
|  - Deterministic Tools: verify_deadline, check_student_eligibility|
|  - OWASP Guardrails + ReAct Loop Limits (maximum_remote_calls=8)  |
|  - Persistent SQLite Vector Store (gemini-embedding-001 + SHA-256)|
|  - Profile-Driven Collector (Remotive, Arbeitnow, The Muse,       |
|                              RemoteOK, RSS/Atom Feeds)            |
+-------------------------------------------------------------------+
```

---

## 3. Component Details & Responsibilities

### 3.1 Web UI & BFF Gateway (`frontend/web`)
* **Stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Prisma ORM (SQLite), Vitest.
* **Key Modules:**
  * `lib/auth/`: `scrypt` password hashing (`timingSafeEqual`), SHA-256 hashed `AuthSession` store, `HttpOnly` cookie and `Bearer` token helpers.
  * `lib/services/`: `auth-service.ts`, `profile-service.ts`, `source-service.ts`, `opportunity-service.ts`, `chat-service.ts`.
  * `lib/ai-client.ts`: Server-only typed FastAPI HTTP client with explicit `AbortSignal.timeout()` and normalized `AiServiceError`.
  * `app/api/`: Thin JSON Route Handlers delegating to `lib/services/*` with `requireAuth()` and `errorResponse()`.
  * `app/(protected)/`: `<Suspense>`-guarded workspace routes (`/dashboard`, `/sources`, `/pipeline`, `/chat`, `/profile`) inside a collapsible left sidebar shell.
* **Database Models (`prisma/schema.prisma`):**
  * `User`, `AuthSession`, `CandidateProfile`, `JobSource`, `SavedOpportunity` (`Discovered` -> `Ready` -> `Submitted`), `ChatSession` (mapping user ownership to FastAPI `externalSessionId`), `EligibilityAssessmentRecord`, `EligibilityOverrideEvent`, `UploadedDocument`, and `ProfileEvidence`.

### 3.2 Internal AI Service (`backend/ai-agent`)
* **Stack:** Python 3.13, FastAPI, Pydantic v2, Google Gemini API (`google-genai`), SQLite vector index, `pytest`.
* **Responsibilities:**
  * Extracts structured `OpportunitySchema` records (with `source_name` and `description_summary`) from raw text and live feeds (`RemotiveSource`, `ArbeitnowSource`, `TheMuseSource`, `RemoteOkSource`, `RssFeedSource` for RSS 2.0/Atom).
  * Analyzes user-submitted public URLs and pasted LinkedIn/Telegram postings via SSRF-safe `url_analyzer.py` (blocking loopback/private/metadata IPs and validating redirects).
  * Indexes and deduplicates embeddings via SHA-256 content hashes with SQL pre-filtering.
  * Runs multi-turn conversational ReAct tool loops (`SessionStore` sliding-window memory) and returns auditable `AgentExecutionTrace` steps.
  * Enforces prompt-injection guardrails (`GuardrailViolation` -> HTTP `400`).

---

## 4. End-to-End Request Flow (Discovery & Chat)

```text
Client (Web/Mobile/Bot)    Next.js BFF (/api/*)        FastAPI (:8000)         Gemini + Tools
         |                          |                         |                      |
         | 1. POST /api/chat        |                         |                      |
         +------------------------->|                         |                      |
         |                          | 2. Verify Cookie/Bearer |                      |
         |                          |    & ChatSession owner  |                      |
         |                          |    Load CandidateProfile|                      |
         |                          |                         |                      |
         |                          | 3. POST /api/v1/chat    |                      |
         |                          +------------------------>| 4. Guardrails +      |
         |                          |    (Scoped Candidate)   |    ReAct Tool Loop   |
         |                          |                         +--------------------->|
         |                          |                         |<---------------------+
         |                          | 5. Reply + Trace        |                      |
         |                          |<------------------------+                      |
         |                          | 6. Save ChatSession turn|                      |
         | 7. Return 200 JSON       |                         |                      |
         |<-------------------------+                         |                      |
```

---

## 5. Security & Future Scaling Notes

1. **Network Isolation:** `backend/ai-agent` binds to loopback/private network (`AI_AGENT_URL` is server-only, never `NEXT_PUBLIC_*`). `GEMINI_API_KEY` stays strictly inside `backend/ai-agent/.env`.
2. **Token & Password Hygiene:** Passwords use per-user random salts + `scrypt`. Session tokens are hashed with SHA-256 before persistence in `AuthSession`.
3. **Tenant Isolation:** Every `SavedOpportunity` and `ChatSession` query filters by `userId` (`404` on mismatch). New `ChatSession` rows are persisted only after FastAPI succeeds so guardrail rejections leave no orphan rows.
4. **PostgreSQL & Service Extraction Path:** Moving from SQLite to PostgreSQL requires updating `provider = "postgresql"` and `DATABASE_URL` in `prisma/schema.prisma`. If traffic grows, `lib/services/*` can be extracted into a dedicated API service without changing `/api/*` client contracts.
