# OpportunityHub (OpportunityOS)

> **Autonomous, Agentic Career & Opportunity Intelligence Platform**  
> *Helping university students and early-career talent discover verified opportunities, evaluate true eligibility, and prepare grounded application materials.*

---

## 📌 Overview

**OpportunityHub** is an AI-powered intelligence platform engineered to eliminate the systemic friction university students and fresh graduates face when seeking internships, scholarships, fellowships, and entry-level positions.

Rather than acting as a passive job board or a generic chatbot, OpportunityHub introduces a proactive **AI Personal Opportunity Agent** that:
1. **Normalizes Unstructured Opportunities:** Ingests chaotic postings from official websites, social channels, and portals into structured, machine-readable schemas.
2. **Deterministic Eligibility Evaluation:** Replaces guesswork with explicit, evidence-backed eligibility assessments (`MATCHED`, `MISSING`, `NEEDS_CONFIRMATION`).
3. **Strict Zero-Hallucination Grounding:** Enforces anti-hallucination guardrails so application materials never fabricate skills, dates, or credentials.
4. **Application Pipeline Tracking:** Manages application deadlines and progress from discovery through decision.

---

## 🏗️ High-Level System Architecture

The target production system is designed with strict separation of concerns, ensuring business rules, canonical persistence, and AI reasoning each have clear ownership:

```text
┌────────────────────────────────────────────────────────┐
│                   Frontend Clients                     │
│    Next.js (Web Client)  │  React Native (Future Mobile)│
└──────────────────────────┬─────────────────────────────┘
                           │ Authenticated REST API (JSON)
                           ▼
┌────────────────────────────────────────────────────────┐
│              backend/core-api (NestJS)                 │
│  - Public API Gateway & Authentication                 │
│  - Business Rules, State Transitions, Authorization    │
│  - Canonical PostgreSQL Database (Prisma ORM)          │
└──────────────────────────┬─────────────────────────────┘
                           │ Internal Service-to-Service API
                           ▼
┌────────────────────────────────────────────────────────┐
│              backend/ai-agent (Python)                 │
│  - LLM Provider Integration (Google Gemini)            │
│  - Structured Extraction Engine (Pydantic)             │
│  - Autonomous ReAct Agent Loop & Tool Calling          │
│  - Strict Grounding & Anti-Hallucination Guardrails    │
└────────────────────────────────────────────────────────┘
```

---

## 🤖 The AI Agent Engine (Current Focus)

We are building OpportunityHub by focusing first on its core intellectual property: the **AI Opportunity Agent**.

Our agent architecture follows the **ReAct (Reason + Act + Observe)** paradigm:

```text
               ┌───────────────────────┐
               │    User Request /     │
               │   Announcement Text   │
               └───────────┬───────────┘
                           │
                           ▼
               ┌───────────────────────┐
       ┌──────►│   Reasoning Engine    │◄──────┐
       │       │    (Gemini Model)     │       │
       │       └───────────┬───────────┘       │
       │                   │ Decides Tool Call │
       │                   ▼                   │
       │       ┌───────────────────────┐       │
       │       │    Tool Execution     │       │
       │       │  - Extract Schema     │       │
       │       │  - Check Eligibility  │       │
       │       │  - Match Profile Fact │       │
       │       └───────────┬───────────┘       │
       │                   │ Tool Result       │
       │                   ▼                   │
       └───────────────────┴───────────────────┘
                           │ Final Decision
                           ▼
               ┌───────────────────────┐
               │  Grounded Response &  │
               │  Structured Outcome   │
               └───────────────────────┘
```

### Key Agent Concepts Practiced:
- **Pydantic Schemas:** Strict data validation for extracted opportunities and user profiles.
- **Tool Calling (Function Calling):** Equipping Gemini with deterministic Python functions.
- **The Agent Loop:** Implementing a handwritten ReAct loop before adopting complex agent frameworks.
- **Memory & State:** Managing conversation scratchpads and structured candidate facts.
- **Grounding Guardrails:** Explicit refusal to fabricate experience or assume unstated eligibility.

---

## 📂 Repository Layout

```text
OpportunityHub/
├── .gitignore                      # Environment, Python, and OS ignore rules
├── README.md                       # Project overview and architecture roadmap
├── docs/                           # Software engineering documentation
│   ├── PRD.md                      # Product Requirements Document
│   ├── architecture/
│   │   ├── system-design.md        # Monolith & microservice integration design
│   │   └── ai-agent-design.md      # ReAct agent loop, tools, and schemas
│   └── development/
│       ├── git-workflow.md         # Branching model, commits, and PR standards
│       └── roadmap.md              # AI Agent implementation milestones
└── backend/
    └── ai-agent/                   # Python AI Agent service (Phase 1 build)
        ├── src/
        │   ├── agent/              # ReAct loop & prompt orchestrator
        │   ├── tools/              # Deterministic tool implementations
        │   ├── schemas/            # Pydantic data models
        │   └── providers/          # Gemini API wrapper
        ├── tests/                  # Unit and integration test suite
        └── requirements.txt        # Python dependencies
```

---

## 🗺️ Engineering Roadmap

- [x] **Milestone 0: Foundation & Professional Documentation** (Git workflow, PRD, Architecture)
- [ ] **Milestone 1: Environment & Gemini SDK Setup** (Python 3.11+, Gemini API authentication)
- [ ] **Milestone 2: Structured Opportunity Extraction** (Pydantic schemas + extraction pipeline)
- [ ] **Milestone 3: Deterministic Tools & Function Calling** (Search, date validation, rule evaluator)
- [ ] **Milestone 4: The Autonomous ReAct Agent Loop** (Think $\rightarrow$ Act $\rightarrow$ Observe loop)
- [ ] **Milestone 5: Verification, Grounding & Evaluation** (Testing against real opportunity announcements)
- [ ] **Milestone 6: FastAPI Service Packaging** (Internal HTTP endpoints for core backend integration)
- [ ] **Milestone 7: NestJS Core Backend & Web Client** (Modular monolith, PostgreSQL, Next.js UI)

---

## 🛠️ Development & Git Standards

This project enforces a professional branch-based development workflow:
* No direct commits to `main`.
* Short-lived task branches (e.g., `feat/agent-react-loop`, `docs/system-design`).
* Semantic Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`).
* For detailed workflows, review [`docs/development/git-workflow.md`](docs/development/git-workflow.md).

---

## 📄 License
This project is proprietary and under active development. All rights reserved.

