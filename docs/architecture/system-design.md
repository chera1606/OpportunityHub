# System Design Document — OpportunityHub

**Version:** 1.0  
**Status:** Architecture Baseline  

---

## 1. System Goals & Philosophy

OpportunityHub is designed as a distributed, service-oriented architecture with strict boundary enforcement:

1. **Clear Separation of Concerns:**
   * Business rules, user authentication, permissions, and canonical database persistence are owned by the **Core Backend (NestJS)**.
   * AI-specific workflows (LLM calls, structured extraction, ReAct agent loops, and prompt engineering) are isolated in an internal **AI Service (Python)**.
2. **Deterministic Rules Over LLM Intuition:**
   * Critical business checks (deadline verification, mandatory graduation criteria, access control) are handled in deterministic code.
   * LLMs are leveraged specifically for natural language understanding, semantic extraction, and generating grounded, evidence-backed explanations.
3. **Internal AI Boundary:**
   * Frontend clients (Web or Mobile) **never** communicate directly with the AI service. All requests flow through the Core API to guarantee authentication, rate-limiting, and audit logging.
4. **Data Ownership:**
   * The AI service does **not** connect directly to the canonical PostgreSQL database. It receives task-scoped payloads and invokes Core API tool endpoints as needed.

---

## 2. High-Level Component Topology

```text
┌────────────────────────────────────────────────────────┐
│                   Frontend Clients                     │
│    Next.js (Web Client)  │  React Native (Future Mobile)│
└──────────────────────────┬─────────────────────────────┘
                           │ HTTPS / JSON (JWT Auth)
                           ▼
┌────────────────────────────────────────────────────────┐
│            Core Backend: backend/core-api              │
│                     (NestJS)                           │
│  ├── Modules: Auth, Users, Opportunities, Applications │
│  ├── Access Control & Input Sanitization               │
│  └── Prisma ORM Client                                 │
└──────────────┬──────────────────────────┬──────────────┘
               │                          │
               │ SQL Queries              │ Internal Service HTTP
               ▼                          ▼
┌──────────────────────────┐  ┌──────────────────────────┐
│        PostgreSQL        │  │     Internal AI Service    │
│    Canonical Database    │  │     backend/ai-agent      │
│  (Users, Profiles, Jobs, │  │         (Python)          │
│        Applications)     │  │  - Gemini LLM Client      │
└──────────────────────────┘  │  - Structured Extractor   │
                              │  - ReAct Agent Loop       │
                              │  - Tool Calling Sandbox   │
                              └──────────────────────────┘
```

---

## 3. Component Details & Responsibilities

### 3.1 Frontend Client (`frontend/web`)
* **Stack:** Next.js (App Router), React, TypeScript, Tailwind CSS.
* **Responsibilities:**
  * Clean, accessible UI for students and graduates to manage their profiles and browse opportunities.
  * Real-time interactive application pipeline board.
  * Markdown-rendered explanations and evidence comparisons.

### 3.2 Core Backend API (`backend/core-api`)
* **Stack:** NestJS, TypeScript, Prisma ORM, PostgreSQL.
* **Responsibilities:**
  * Serves client-facing REST API (`/api/v1/*`).
  * Manages authentication (JWT / sessions) and authorization.
  * Validates and executes state transitions for applications (`Discovered` $\rightarrow$ `Ready` $\rightarrow$ `Submitted`).
  * Enforces database transactions and integrity.
  * Acts as the secure gateway to the internal AI service.

### 3.3 Internal AI Service (`backend/ai-agent`)
* **Stack:** Python 3.11+, Pydantic v2, Google Gemini API (`google-genai`), FastAPI.
* **Responsibilities:**
  * Ingests raw announcement text and parses it into typed opportunity models.
  * Orchestrates the autonomous ReAct agent loop for complex matching.
  * Implements tools (e.g., date parsing, profile-to-requirement comparator).
  * Enforces strict anti-hallucination guardrails and evidence tracing.

---

## 4. End-to-End Request Flow (Opportunity Analysis)

Below is the sequence of events when a candidate requests an eligibility assessment:

```text
User (Browser)         Core API (NestJS)          AI Service (Python)          Gemini API
     │                         │                           │                       │
     │ 1. POST /assess         │                           │                       │
     ├────────────────────────►│                           │                       │
     │                         │ 2. Fetch User Profile     │                       │
     │                         │    & Opportunity record   │                       │
     │                         │                           │                       │
     │                         │ 3. POST /internal/assess  │                       │
     │                         ├──────────────────────────►│                       │
     │                         │    (Scoped Payload)       │ 4. Run ReAct Loop     │
     │                         │                           ├──────────────────────►│
     │                         │                           │    Reason & Tool Call │
     │                         │                           │◄──────────────────────┤
     │                         │                           │                       │
     │                         │                           │ 5. Validate Schema    │
     │                         │                           │    & Check Evidence   │
     │                         │ 6. Assessment Result      │                       │
     │                         │◄──────────────────────────┤                       │
     │ 7. Return 200 OK        │                           │                       │
     │◄────────────────────────┤                           │                       │
     │  (Categorized Match)    │                           │                       │
```

---

## 5. Security & Isolation Architecture

1. **Network Isolation:** In production, `backend/ai-agent` is deployed in a private network VPC and not exposed to the public internet.
2. **Principal of Least Privilege:** Payloads sent to the AI service are strictly scoped to the active task (e.g., specific profile facts and opportunity text).
3. **No Database Direct Access:** The Python service cannot query or alter PostgreSQL directly. Any required data lookup occurs through authorized internal tool endpoints provided by the Core API.
4. **Credential Isolation:** API keys for external LLM providers (e.g., `GEMINI_API_KEY`) are kept strictly inside the AI service environment and never exposed to the frontend or clients.

