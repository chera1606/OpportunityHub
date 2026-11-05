# AI Agent Architecture & Design — OpportunityHub

**Component:** `backend/ai-agent`  
**Core Technologies:** Python 3.11+, Google Gemini (`google-genai`), Pydantic v2  
**Status:** Inception & Engineering Specification  

---

## 1. What Makes This an AI Agent?

A standard LLM implementation takes a single prompt and returns a single text response (one-shot generation). 

An **AI Agent**, by contrast, possesses:
1. **Perception:** Ingests inputs and structures them into state.
2. **Reasoning (Brain):** Dynamically decides *what* needs to be done next and *which* tool to call.
3. **Action (Tools):** Executes deterministic code (APIs, parsers, database lookups, calculators).
4. **Observation:** Receives the tool outputs back and reflects on whether the task is complete.
5. **State/Memory:** Maintains an execution scratchpad across multiple reasoning turns.

---

## 2. The ReAct (Reason + Act + Observe) Loop

OpportunityHub's agent is engineered on the **ReAct pattern**. The loop continues until the agent has verified all criteria or hits an execution safety limit:

```text
               ┌─────────────────────────────────────────┐
               │              User / Task                │
               │   "Assess my eligibility for this role" │
               └────────────────────┬────────────────────┘
                                    │
                                    ▼
                      ┌───────────────────────────┐
                      │    Initialize Scratchpad  │
                      └─────────────┬─────────────┘
                                    │
       ┌────────────────────────────┴────────────────────────────┐
       ▼                                                         │
┌──────────────┐                                                 │
│   Thought    │ Model reflects: "First I need to extract the    │
│  (Reasoning) │ mandatory requirements from the job posting."   │
└──────┬───────┘                                                 │
       │                                                         │
       ▼                                                         │
┌──────────────┐                                                 │
│    Action    │ Model calls tool:                               │
│ (Tool Call)  │ `extract_requirements(posting_text)`            │
└──────┬───────┘                                                 │
       │                                                         │
       ▼                                                         │
┌──────────────┐                                                 │
│ Observation  │ Tool executes deterministically & returns:      │
│(Tool Output) │ `{"hard_criteria": ["Class of 2025", "Python"]}`│
└──────┬───────┘                                                 │
       │                                                         │
       └────────────────────────────┬────────────────────────────┘
                                    │
                  Has the agent gathered all evidence?
                         ├── NO  ──► [Next ReAct Turn]
                         └── YES ──► [Generate Final Assessment]
                                    │
                                    ▼
                      ┌───────────────────────────┐
                      │ Grounded Assessment Model │
                      │  (Pydantic Validated)     │
                      └───────────────────────────┘
```

---

## 3. Core Agent Tool Suite

Tools are typed Python functions exposed to Gemini via Native Function Calling. Each tool has a deterministic implementation and returns structured data.

### Tool 1: `extract_opportunity_schema`
* **Purpose:** Deconstructs unstructured announcement text into a structured Pydantic `Opportunity` model.
* **Input:** Raw text / HTML string.
* **Output:** JSON object containing title, organization, deadline, education levels, mandatory skills, and original URL.

### Tool 2: `verify_deadline`
* **Purpose:** Checks whether an opportunity is still open without relying on LLM date guesswork.
* **Input:** `deadline_str: str`, `timezone_str: str`.
* **Output:** `{"is_expired": bool, "days_remaining": int, "normalized_utc": str}`.

### Tool 3: `evaluate_hard_eligibility`
* **Purpose:** Evaluates Tier-1 dealbreaker criteria (e.g., enrolled student status, graduation year, location).
* **Input:** `candidate_profile: dict`, `mandatory_criteria: list`.
* **Output:** `{"status": "PASS" | "FAIL" | "UNKNOWN", "reasons": [...]}`.

### Tool 4: `find_profile_evidence`
* **Purpose:** Searches candidate CV and project records to find verifiable proof of required skills.
* **Input:** `candidate_profile: dict`, `required_skill: str`.
* **Output:** `{"found": bool, "evidence_snippets": list[str], "confidence": "HIGH" | "NONE"}`.

---

## 4. Pydantic Schemas & Data Contracts

Data passing in and out of the agent is strictly enforced using Pydantic models.

### Opportunity Schema
```python
from pydantic import BaseModel, HttpUrl
from typing import Optional
from datetime import date
from enum import Enum

class OpportunityType(str, Enum):
    INTERNSHIP = "internship"
    SCHOLARSHIP = "scholarship"
    FELLOWSHIP = "fellowship"
    ENTRY_LEVEL = "entry_level"

class OpportunitySchema(BaseModel):
    title: str
    organization: str
    opportunity_type: OpportunityType
    source_url: HttpUrl
    deadline: Optional[date]
    is_remote: bool
    target_graduation_years: list[int]
    mandatory_skills: list[str]
    preferred_skills: list[str] = []
    application_instructions: str
```

### Assessment Schema
```python
class MatchStatus(str, Enum):
    MATCHED = "matched"
    MISSING = "missing"
    NEEDS_CONFIRMATION = "needs_confirmation"

class CriterionEvaluation(BaseModel):
    requirement: str
    status: MatchStatus
    evidence: Optional[str] = None
    explanation: str

class AssessmentResult(BaseModel):
    overall_compatibility_score: float  # 0.0 to 1.0
    tier1_hard_eligibility_pass: bool
    breakdown: list[CriterionEvaluation]
    summary_for_candidate: str
```

---

## 5. Anti-Hallucination & Grounding Guardrails

To protect early-career candidates, the agent operates under strict safety invariants:

1. **The Negative Constraint Rule:** The system prompt explicitly instructs the agent:
   > *"You must NEVER assume, extrapolate, or invent candidate qualifications, employment dates, or skills. If a qualification is not explicitly mentioned in the profile, its status MUST be marked as `MISSING` or `NEEDS_CONFIRMATION`."*
2. **Mandatory Evidence Traceability:** Every `MATCHED` criterion must cite the exact project title, bullet point, or degree record that proves it.
3. **Execution Safety Limits:**
   * Maximum ReAct turns: 5 iterations.
   * Maximum tool execution timeout: 10 seconds.
   * If the model loops or exceeds turn limits, it safely fails with a descriptive partial assessment.

