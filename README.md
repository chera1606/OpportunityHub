# OpportunityHub

> **AI Career & Opportunity Intelligence Platform**  
> *Discover verified opportunities, check real eligibility deterministically, track applications, and chat with a tool-using career advisor.*

---

## Overview

OpportunityHub is a 2-tier full-stack platform designed with strict separation between user/application state and AI reasoning:

1. **Live Profile-Driven Collector:** Expands a candidate's target role and skills to fetch postings from Remotive, Arbeitnow, The Muse, RemoteOK, and custom RSS/Atom feeds, extract structured schemas with provenance, and deduplicate into a persistent vector index.
2. **SSRF-Safe URL & Post Analyzer:** Paste any public job link or raw post text (e.g. LinkedIn or Telegram Afriwork) to detect whether a real job is posted, extract full details, and check eligibility against your profile.
3. **Deterministic Eligibility Verification & Evidence Management:** Evaluates 3-tier eligibility (`ELIGIBLE` / `POTENTIALLY_ELIGIBLE` / `NEEDS_REVIEW` / `NOT_ELIGIBLE`) and separates explainable Opportunity Fit from qualification blockers.
4. **CV & Document Parsing (Profile Verification Center):** Upload PDF or DOCX CVs, transcripts, or certificates privately via the BFF, extract structured profile suggestions via PyMuPDF / `python-docx` + Gemini, and review/edit/confirm/reject each attribute individually (`user_provided` -> `document_extracted` -> `user_confirmed` vs independently `verified`).
5. **Multi-Turn AI Career Chat:** Supports follow-up questions with sliding-window memory, prompt-injection guardrails, and expandable tool traces.
6. **Application Pipeline Tracker & Job Details Drawer:** Inspect full posting summaries and source links in a slide-over drawer and track applications from `Discovered` -> `Ready` -> `Submitted`.
7. **Mobile & Telegram-Ready BFF:** All business logic lives in `frontend/web/lib/services/` behind standard JSON REST endpoints (`/api/*`) supporting both `HttpOnly` web cookies and `Authorization: Bearer <token>` headers.

---

## System Architecture (2-Tier)

```text
+-------------------------------------------------------------------+
|   Web Browser (Cookies)  |  Future Mobile App  |  Telegram Bot    |
+---------------------------------+---------------------------------+
                                  | JSON REST API (/api/*)
                                  v
+-------------------------------------------------------------------+
|          frontend/web (Next.js 16 BFF + UI + Prisma SQLite)       |
|  - Auth (scrypt + SHA-256 sessions), Profile, Pipeline, Chat      |
|  - All AI calls proxied server-side via lib/ai-client.ts          |
+---------------------------------+---------------------------------+
                                  | Internal HTTP (http://127.0.0.1:8000)
                                  v
+-------------------------------------------------------------------+
|          backend/ai-agent (Python 3.13 + FastAPI + Gemini)        |
|  - Structured Extraction, ReAct Tool Loop, Guardrails             |
|  - SQLite Vector Store (gemini-embedding-001) + Job Collectors    |
+-------------------------------------------------------------------+
```

For full architectural details, see [`docs/architecture/system-design.md`](docs/architecture/system-design.md).

---

## Repository Layout

```text
OpportunityHub/
├── backend/
│   └── ai-agent/               # Python + FastAPI AI microservice (port 8000)
│       ├── src/
│       │   ├── collectors/     # Remotive, Arbeitnow, The Muse, RemoteOK, RSS/Atom & pipeline
│       │   ├── guardrails/     # OWASP prompt-injection & loop limits
│       │   ├── memory/         # Sliding-window SessionStore
│       │   ├── schemas/        # Pydantic v2 models
│       │   ├── services/       # Extraction, assessment, discovery, chat, SSRF-safe URL analyzer
│       │   ├── tools/          # Deadline, eligibility, semantic search tools
│       │   ├── vectorstore/    # Persistent SQLite vector index
│       │   └── main.py         # FastAPI application
│       └── tests/              # Deterministic pytest unit & API tests
├── frontend/
│   └── web/                    # Next.js 16 App Router UI + BFF (port 3000)
│       ├── app/
│       │   ├── (protected)/    # Auth-guarded pages: /dashboard, /sources, /pipeline, /chat, /profile
│       │   ├── api/            # JSON REST endpoints (/api/auth/*, /api/profile, /api/sources/*, /api/opportunities/*, /api/chat/*)
│       │   ├── login/          # Sign-in and registration page
│       │   └── page.tsx        # Landing page
│       ├── components/         # Reusable React UI components
│       ├── lib/
│       │   ├── auth/           # scrypt hashing, session tokens, cookies
│       │   ├── services/       # Reusable domain services (BFF core)
│       │   ├── types/          # Shared TypeScript contracts
│       │   ├── ai-client.ts    # Server-only FastAPI client
│       │   └── prisma.ts       # Prisma singleton
│       ├── prisma/             # SQLite schema and migrations
│       └── tests/              # Deterministic Vitest unit suites
└── docs/                       # PRD, system design, agent design, roadmap, git workflow
```

---

## Local Development Quickstart

### 1. Start the AI Agent Service (`backend/ai-agent`, port `8000`)

```powershell
cd backend/ai-agent
# Ensure GEMINI_API_KEY is set in backend/ai-agent/.env
..\..\.venv\Scripts\python.exe -m uvicorn src.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Start the Next.js Web App & BFF (`frontend/web`, port `3000`)

In a second PowerShell terminal:

```powershell
cd frontend/web
# Ensure .env matches .env.example (DATABASE_URL + AI_AGENT_URL="http://127.0.0.1:8000")
npx prisma migrate dev
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## Running Tests & Verification

### Backend AI Service (`backend/ai-agent`)

```powershell
cd backend/ai-agent
..\..\.venv\Scripts\python.exe -m pytest
```

### Frontend & BFF (`frontend/web`)

```powershell
cd frontend/web
npm test
npx tsc --noEmit
npm run lint
npm run build
```

---

## Git Standards

* `main` holds tagged releases (`v1.0.0`).
* Integration happens on `dev`; features are built on short-lived branches (`feat/*`) using atomic Conventional Commits (`feat:`, `test:`, `refactor:`, `chore:`, `docs:`).
* See [`docs/development/git-workflow.md`](docs/development/git-workflow.md).
