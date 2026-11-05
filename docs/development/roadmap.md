# Engineering & Learning Roadmap — OpportunityHub

**Target Focus:** AI Agent First Implementation  
**Methodology:** Hands-on concept mastery (Code and understand every line yourself)  

---

## 🧭 Phased Milestones

### 🏁 Phase 0: Foundation & Professional Documentation (CURRENT)
- [x] Create and configure clean Git repository (`OpportunityHub`).
- [x] Configure comprehensive `.gitignore` for Python, Node, and secrets.
- [x] Establish professional PRD, Architecture, and Agent Design documentation.
- [ ] Push first documentation branch (`docs/project-setup`) to GitHub and merge to `main`.

---

### 🐍 Phase 1: Python Environment & Gemini SDK Setup
* **Concepts to master:** Virtual environments, dependency isolation, environment variable management, LLM SDK initialization.
- [ ] Initialize `backend/ai-agent/` directory structure.
- [ ] Set up Python virtual environment (`.venv`) and `requirements.txt`.
- [ ] Install the official Google GenAI SDK (`google-genai`).
- [ ] Write a verified smoke-test script connecting to Gemini 2.5 Flash.
- [ ] Implement secure `.env` credential management.

---

### 📐 Phase 2: Schema Engineering & Structured Extraction
* **Concepts to master:** Pydantic v2 data modeling, JSON Schema enforcement, zero-shot structured extraction.
- [ ] Implement `OpportunitySchema` and `UserProfile` Pydantic models.
- [ ] Build the structured extraction pipeline: raw announcement text $\rightarrow$ validated Pydantic model.
- [ ] Implement error handling for missing deadlines, unstated locations, and malformed dates.
- [ ] Create test fixtures with 3 real opportunity announcements.

---

### 🔧 Phase 3: Deterministic Tools & Function Calling
* **Concepts to master:** Function calling / Tool use protocols, typed tool signatures, deterministic verification vs. probabilistic generation.
- [ ] Implement `verify_deadline` tool (date parsing, timezone calculation, expiration check).
- [ ] Implement `check_hard_eligibility` tool (Tier-1 graduation year, enrolled student checks).
- [ ] Implement `find_profile_evidence` tool (scanning candidate skills and project bullets for proof).
- [ ] Register tools with Gemini function calling interface.

---

### 🔄 Phase 4: The Autonomous ReAct Agent Loop
* **Concepts to master:** The ReAct pattern (Reasoning + Acting + Observing), scratchpad memory, multi-turn tool orchestration, stopping conditions.
- [ ] Build the manual ReAct agent loop in pure Python (no complex framework black-boxes).
- [ ] Implement turn-by-turn scratchpad recording (Thoughts, Tool Actions, Observations).
- [ ] Implement safety bounds: maximum 5 turns, timeout handling, error recovery.
- [ ] Validate end-to-end multi-step assessment workflow.

---

### 🛡️ Phase 5: Grounding, Guardrails & Evaluation
* **Concepts to master:** Hallucination prevention, evidence citation, evaluation datasets, precision/recall on eligibility checks.
- [ ] Inject strict negative constraints into system instructions.
- [ ] Build the Evidence Linker (every `MATCHED` skill must cite CV excerpt).
- [ ] Assemble an evaluation test suite with 10 real sample opportunities.
- [ ] Benchmark false-positive and false-negative rates.

---

### 🚀 Phase 6: Internal FastAPI Service
* **Concepts to master:** REST API design, service-to-service communication, request validation, async job orchestration.
- [ ] Wrap the agent in a lightweight FastAPI application.
- [ ] Expose internal endpoints: `POST /internal/extract` and `POST /internal/assess`.
- [ ] Add OpenAPI documentation and correlation/trace IDs.
- [ ] Write end-to-end integration tests.

---

### 🌐 Phase 7: Fullstack Platform Integration (Future)
- [ ] Scaffold `backend/core-api` (NestJS modular monolith).
- [ ] Set up PostgreSQL and Prisma schemas.
- [ ] Implement Core API $\rightarrow$ AI Service client adapter.
- [ ] Scaffold `frontend/web` (Next.js candidate dashboard).

