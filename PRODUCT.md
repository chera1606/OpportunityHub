# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two early-career personas, served equally:

- **University students** (undergrad/master's, final years): internships, co-ops, scholarships, fellowships; constrained by enrollment status, graduation windows, limited experience, and part-time availability.
- **Recent graduates** (0–24 months post-grad): graduate trainee programs, junior roles, fellowships; overcoming the "needs experience" paradox by mapping academic projects to industry impact.

## Product Purpose

OpportunityHub is an AI career and opportunity intelligence platform. It discovers and normalizes job/opportunity postings from fragmented sources, verifies eligibility deterministically (never hallucinated match percentages), manages the application pipeline end-to-end — including employer email replies — and provides a tool-using AI career advisor. Success means a student never misses a deadline, never applies somewhere they are ineligible for, and always knows the status of every application.

## Positioning

Deterministic, explainable eligibility verification (`ELIGIBLE` / `POTENTIALLY_ELIGIBLE` / `NEEDS_REVIEW` / `NOT_ELIGIBLE`) instead of generic AI match scores; strictly grounded application assets that never fabricate experience; and a privacy-first employer-reply workflow where the agent proposes and the human approves — nothing is sent or changed without consent.

## Operating Context

- Web app surfaces: Today (daily briefing), Discover (matched opportunities), Pipeline (application tracker), Replies (employer email inbox), Sources (job boards/Telegram), Advisor (AI chat), Profile (CV/document verification center, preferences), Email Settings.
- Documents and evidence live in a profile verification center: uploaded CVs/transcripts are parsed into structured suggestions the user confirms field-by-field.
- Employer replies enter via paste or a forwarding address (privacy-first); Gmail read-only connection is optional and later.
- Designed for students who live in fragmented inboxes, Telegram channels, and university noticeboards.

## Capabilities and Constraints

- 2-tier architecture: Next.js 16 BFF (`frontend/web`, Prisma + SQLite) proxies all AI calls to a Python FastAPI service (`backend/ai-agent`, Gemini).
- Job collection from Remotive, Arbeitnow, The Muse, RemoteOK, RSS/Atom, and pasted URLs/posts (SSRF-safe analyzer).
- Three-tier requirement schema (hard eligibility / mandatory skills / preferred) mapped to three-state verification.
- Application pipeline: Discovered → Ready → Submitted → outcome stages; per-application timeline built from employer replies.
- Agent proposes actions on replies (draft reply, reminder, status update, gentle rejection note, scam warning); student approves each; drafts are copied, never auto-sent.
- Scam detection warns on fee requests and similar red flags.
- Real product, pre-launch: no public claims, testimonials, or metrics exist yet — do not fabricate them.

## Brand Commitments

- Canonical name: **OpportunityHub** (the PRD's "OpportunityOS" is superseded).
- Voice: trustworthy, calm, precise — a careful assistant for high-stakes applications, not a hype-driven job board.
- Existing visual system: CSS custom-property tokens (`--surface`, `--ink`, `--accent`, status colors), 12px radii, mono uppercase kickers, Tailwind 4. Preserve incumbent identity in refinements.

## Evidence on Hand

- `docs/product/PRD.md` — full PRD with personas, requirement schema, FRs, guardrails.
- `README.md`, `docs/architecture/system-design.md`, `docs/architecture/ai-agent-design.md` — architecture and feature truth.
- `frontend/web/app/(protected)/` — implemented surfaces listed above.
- No real user testimonials, press, or usage metrics exist yet; none should be invented.

## Product Principles

1. **Verify, don't guess.** Eligibility and match claims must be deterministic and explainable; the AI proposes, rules dispose.
2. **The human approves.** No email is sent, no status changes, no external action happens without explicit student consent.
3. **Privacy by default.** Start with the smallest data intake that works (paste/forward); broader access is opt-in and clearly scoped.
4. **Grounded output.** Never fabricate credentials, dates, or claims — in documents, chat, or UI copy.
5. **One place for the whole journey.** Discovery → eligibility → application → reply → decision lives in a single hub, not scattered tabs and inboxes.
