# Product Requirements Document (PRD)

## Project: OpportunityOS
**Subtitle:** AI-Powered Personal Opportunity & Career Assistant  
**Target Audience:** University Students & Recent Graduates  
**Status:** In Inception / Blueprint Stage  
**Author:** Pair-Programming Engineering Team  

---

## 1. Executive Summary & Problem Definition

### 1.1 The Vision
OpportunityOS is an autonomous, agentic career intelligence platform that bridges the gap between opportunities (internships, scholarships, fellowships, and graduate jobs) and qualified candidates (students and early-career talent). 

Instead of functioning as a passive job board or generic resume writer, OpportunityOS acts as a proactive **AI Personal Assistant** that:
1. Ingests raw candidate backgrounds (CVs, GitHub, coursework, projects).
2. Discovers and parses opportunities from fragmented sources into structured data.
3. Critically evaluates real eligibility without hallucinating qualifications.
4. Generates strictly grounded application assets (tailored CV bullet points, cover letters, checklists).
5. Manages deadlines and application pipelines autonomously.

---

### 1.2 The Problem Statement
Job seekers—specifically university students and recent graduates—face severe systemic friction:

| Friction Point | Reality Today | OpportunityOS Solution |
| :--- | :--- | :--- |
| **1. Extreme Fragmentation** | Listings are scattered across LinkedIn, Telegram channels, university noticeboards, company portals, and Twitter/X. | Aggregates and normalizes announcements into a unified, structured catalog with verified source URLs. |
| **2. Ephemeral Deadlines** | Announcements often don't have clear closure notices; applicants waste time applying to expired positions. | Agent autonomously runs verification checks against expiration dates before recommending roles. |
| **3. Complex Unstructured Requirements** | Long text posts with buried criteria (e.g., "Must graduate between 2024–2026", "Must be available full-time for 3 months"). | Deconstructs unstructured posts into a strict, machine-readable requirement schema. |
| **4. Qualification Anxiety & Guesswork** | Candidates don't know whether they meet the criteria or if applying will waste their time. | Performs a multi-point eligibility check categorizing requirements into *Matched*, *Missing*, or *Needs Confirmation*. |
| **5. Tedious Document Tailoring** | Manually re-tailoring resumes and writing personalized cover letters takes hours for every single application. | Autonomously recommends project highlights and generates targeted drafts based strictly on the user's verified history. |
| **6. The Hallucination Danger in AI** | Generic AI tools (like raw ChatGPT prompts) frequently invent fake job experiences or credentials to fit job descriptions. | Enforces strict factual grounding: **never** fabricates dates, employers, or unverified skills. |
| **7. Pipeline Chaos** | Tracking 20+ applications across email threads, spreadsheets, and portals leads to missed deadlines and interview chaos. | Integrated application tracker that monitors status from *Discovered* to *Decision*. |

---

## 2. Target User Personas

OpportunityOS is engineered specifically to support two distinct early-career personas:

### Persona A: The University Student ("Alex")
* **Status:** 2nd to final-year undergraduate or master's student.
* **Primary Needs:** 
  * Summer internships, co-ops, winter training programs, academic scholarships, research fellowships.
* **Key Constraints:** 
  * Limited professional experience; profile dominated by academic coursework, hackathons, and personal projects.
  * Strict availability restrictions (e.g., maximum 20 hours/week during semesters, or full-time only during university breaks).
  * Strict graduation date eligibility (e.g., "Must be returning to school after internship").

### Persona B: The Recent Graduate / Early Career ("Maya")
* **Status:** Graduated within the past 0–24 months.
* **Primary Needs:** 
  * Graduate trainee programs, junior software engineering roles, full-time fellowships, entry-level positions.
* **Key Constraints:** 
  * Transitioning from academic projects to professional credibility.
  * Overcoming the "needs 1-2 years experience" paradox by mapping university/capstone projects to real industry impact.
  * Needs immediate full-time employment and relocation or remote flexibility.

---

## 3. Defining the Requirements: Schema & Verification Model

### 3.1 The 3-Tier Requirement Hierarchy
Every opportunity announcement is parsed into three distinct qualification tiers:

```
┌────────────────────────────────────────────────────────┐
│                   Opportunity Schema                   │
├────────────────────────────────────────────────────────┤
│ Tier 1: Hard Eligibility (Deal-breakers)               │
│ - Degree Level (e.g., BSc, MSc, High School)           │
│ - Academic Status (Enrolled Student vs. Graduated)     │
│ - Graduation Window (e.g., Class of 2024 - 2026)       │
│ - Location & Work Authorization (Remote, Ethiopia, etc)│
│ - Availability & Time Commitment (Full-time, Part-time)│
│ - Application Deadline                                 │
├────────────────────────────────────────────────────────┤
│ Tier 2: Mandatory Technical / Domain Skills            │
│ - Non-negotiable technical skills (e.g., Python, SQL)  │
│ - Specific domain knowledge (e.g., REST APIs, RAG)     │
├────────────────────────────────────────────────────────┤
│ Tier 3: Preferred / Nice-to-Have                       │
│ - Bonus skills (e.g., Docker, AWS, prior open-source)  │
│ - Competitive advantages                               │
└────────────────────────────────────────────────────────┘
```

### 3.2 The 3-State Match Verification Logic
Rather than a naive percentage match, OpportunityOS evaluates each requirement against the candidate's profile using three explicit states:

1. **`MATCHED`**: Concrete, verifiable proof exists in the candidate's profile (e.g., GitHub repo, CV project, or coursework).
2. **`MISSING`**: Candidate explicitly fails or lacks the requirement (e.g., candidate has not graduated yet, but role requires graduation; or candidate has 0 Python knowledge for a Python role).
3. **`NEEDS_CONFIRMATION`**: The requirement cannot be proven or disproven by the CV alone (e.g., "Available to relocate to Addis Ababa by July?"). The system prompts the user to confirm.

---

## 4. Functional Requirements (FR)

### FR-1: Profile Parsing & Structured Ingestion
* **FR-1.1**: The system must accept raw text, Markdown, or PDF resumes.
* **FR-1.2**: An AI extraction agent parses the document into a validated Pydantic schema:
  * Education (Institution, Degree, Dates, GPA if present).
  * Technical Skills & Frameworks.
  * Projects (Title, Tech stack, Description, Metrics/Outcomes).
  * Work / Internship Experience.
  * Target Preferences (Target roles, locations, opportunity types).

### FR-2: Opportunity Discovery & Schema Normalization
* **FR-2.1**: The discovery agent crawls/fetches announcements from supported sources (manual import, RSS/APIs, web sources).
* **FR-2.2**: The agent deconstructs unstructured announcements into the structured Opportunity Schema.
* **FR-2.3**: Every record must retain the verified original source link, publisher name, and announcement date.
* **FR-2.4**: The system checks if the deadline has passed; expired opportunities are archived.

### FR-3: Smart Eligibility & Match Analysis
* **FR-3.1**: The matching agent compares candidate profile vectors and structured criteria against opportunity requirements.
* **FR-3.2**: Computes a transparent match assessment:
  * Overall Compatibility Score (e.g., 85% Strong Match).
  * Requirement breakdown with `MATCHED`, `MISSING`, and `NEEDS_CONFIRMATION` tags.
  * Human-readable AI explanation of strengths and gaps.

### FR-4: Grounded Application Workspace
* **FR-4.1**: **Anti-Hallucination Guardrail**: The agent must NEVER invent work history, skills, or awards.
* **FR-4.2**: Suggests which specific projects from the candidate's profile are most relevant for the target opportunity.
* **FR-4.3**: Generates a tailored cover letter draft connecting real candidate experience to the job description.
* **FR-4.4**: Generates a pre-submission checklist (Transcripts, Portfolio links, Reference letters).

### FR-5: Application Tracker & Pipeline
* **FR-5.1**: Manages application records through stages:
  `Discovered` $\rightarrow$ `Eligibility Checked` $\rightarrow$ `Drafting` $\rightarrow$ `Ready to Submit` $\rightarrow$ `Submitted` $\rightarrow$ `Interview` $\rightarrow$ `Decision`.
* **FR-5.2**: Alerts user to approaching deadlines for saved opportunities.
* **FR-5.3**: Human-in-the-loop: The agent never automatically submits applications without explicit user review and manual action.

---

## 5. Non-Functional Requirements & Safety Guardrails

| Requirement | Specification |
| :--- | :--- |
| **Zero Hallucination** | System prompts must include strict negative constraints forbidding generation of unverified candidate qualifications. |
| **Privacy & PII Protection** | Candidate personal contact information is kept locally or in encrypted storage; stripped before calling non-private LLM endpoints if requested. |
| **Auditability & Provenance** | Every extracted job requirement must link back to the exact sentence or excerpt from the original announcement. |
| **Extensibility** | Built with modular tools so new crawlers, databases, or LLM providers can be swapped with zero breaking changes. |

---

## 6. Mapping to the AI Agent Roadmap (roadmap.sh/ai-agents)

```
[roadmap.sh Concept]             [OpportunityOS Implementation]
────────────────────────────────────────────────────────────────
Perception & Input        ───►   CV Ingestion & User Intent Parser
Reasoning & Planning      ───►   OpportunityOS ReAct Agent Loop
Tool Invocation           ───►   Native Function Calling (search, extract, match)
Observation & Reflection  ───►   Eligibility Grounding & Deadline Verifier
Agent Memory              ───►   Short-term scratchpad + Long-term profile DB
Multi-Agent Orchestration ───►   Discovery Agent + Match Agent + Prep Agent
Evaluation & Guardrails   ───►   Anti-hallucination & PII filters
```
