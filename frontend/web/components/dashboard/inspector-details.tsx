"use client";

import { useId, useState } from "react";
import type { CriterionCheck, FitAssessment } from "@/lib/types/ai";
import { StatusPill, type StatusToken } from "@/components/ui/status-pill";

function criterionStatusToDisplay(status: CriterionCheck["status"]): {
  token: StatusToken;
  label: string;
} {
  if (status === "MATCHED") return { token: "MATCHED", label: "Matches" };
  if (status === "MISSING") return { token: "MISSING", label: "Not met" };
  if (status === "CONFLICT") {
    return { token: "MISSING", label: "Conflicting information" };
  }
  if (status === "UNVERIFIED") {
    return { token: "NEEDS_CONFIRMATION", label: "Unverified" };
  }
  return { token: "NEEDS_CONFIRMATION", label: "Needs confirmation" };
}

function formatProfileStateLabel(state: CriterionCheck["profile_state"]): string {
  switch (state) {
    case "verified":
      return "Verified in profile";
    case "user_confirmed":
      return "Confirmed in profile";
    case "document_extracted":
      return "Extracted from CV";
    case "user_provided":
      return "Listed in profile";
    case "outdated":
      return "May be outdated";
    case "missing":
    default:
      return "Not specified / missing";
  }
}

function FitBreakdownRow({ label, value }: { label: string; value: number }) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
        <span>{label}</span>
        <span className="tabular-mono font-medium text-[var(--ink)]">
          {pct}%
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-[6px] bg-[var(--surface-subtle)]">
        <div
          className="h-full rounded-[6px] bg-[var(--accent)] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function FitBreakdownCard({ fit }: { fit: FitAssessment }) {
  return (
    <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[var(--ink)]">
          Profile Match ({Math.round(fit.score * 100)}%)
        </span>
        <span className="tabular-mono text-[11px] font-medium text-[var(--ink-secondary)]">
          {fit.label}
        </span>
      </div>
      <FitBreakdownRow
        label="Mandatory skills coverage"
        value={fit.components.mandatory_skill_coverage}
      />
      <FitBreakdownRow
        label="Preferred skills coverage"
        value={fit.components.preferred_skill_coverage}
      />
      <FitBreakdownRow
        label="Semantic profile match"
        value={fit.components.semantic_similarity}
      />
      <FitBreakdownRow
        label="Role alignment"
        value={fit.components.role_alignment}
      />
      <p className="text-[11px] text-[var(--ink-muted)] pt-0.5">
        Profile match reflects relevance only; mandatory criteria above determine eligibility.
      </p>
    </div>
  );
}

export function EligibilityAssessmentTable({
  checks,
}: {
  checks: CriterionCheck[];
}) {
  const [expandedQuotes, setExpandedQuotes] = useState<Set<number>>(
    () => new Set()
  );
  const quoteIdPrefix = useId();

  if (checks.length === 0) {
    return (
      <p className="text-xs text-[var(--ink-muted)]">
        No structured requirement checks were recorded for this posting.
      </p>
    );
  }

  function toggleQuote(idx: number) {
    setExpandedQuotes((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }

  return (
    <div className="rounded-[8px] border border-[var(--border)] overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
          <tr>
            <th scope="col" className="px-3 py-2">Requirement</th>
            <th scope="col" className="px-3 py-2">Your profile</th>
            <th scope="col" className="px-3 py-2 text-right">Result</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)] bg-[var(--surface)]">
          {checks.map((chk, idx) => {
            const disp = criterionStatusToDisplay(chk.status);
            const isOpen = expandedQuotes.has(idx);
            return (
              <tr key={`${chk.requirement_id}-${idx}`} className="align-top">
                <td className="px-3 py-2.5 space-y-1">
                  <p className="font-medium text-[var(--ink)]">
                    {chk.requirement_text}
                  </p>
                  <p className="text-[11px] text-[var(--ink-secondary)]">
                    {chk.reason}
                  </p>
                  {chk.supporting_quote ? (
                    <div>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={`${quoteIdPrefix}-quote-${idx}`}
                        onClick={() => toggleQuote(idx)}
                        className="rounded-[6px] text-[11px] font-medium text-[var(--accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                      >
                        {isOpen ? "Hide source quote" : "View source quote"}
                      </button>
                      {isOpen ? (
                        <blockquote
                          id={`${quoteIdPrefix}-quote-${idx}`}
                          className="mt-1 rounded-[6px] border-l-2 border-[var(--border-strong)] bg-[var(--surface-muted)] px-2.5 py-1.5 text-[11px] italic text-[var(--ink-secondary)]"
                        >
                          &ldquo;{chk.supporting_quote}&rdquo;
                        </blockquote>
                      ) : null}
                    </div>
                  ) : null}
                </td>
                <td className="px-3 py-2.5 text-[11px] text-[var(--ink-secondary)] whitespace-nowrap">
                  {formatProfileStateLabel(chk.profile_state)}
                </td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                  <StatusPill token={disp.token} label={disp.label} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function TierChecksSection({
  heading,
  checks,
}: {
  heading: string;
  checks: CriterionCheck[];
}) {
  if (checks.length === 0) return null;
  return (
    <div className="space-y-2">
      <h4 className="text-xs font-semibold text-[var(--ink)]">{heading}</h4>
      <EligibilityAssessmentTable checks={checks} />
    </div>
  );
}
