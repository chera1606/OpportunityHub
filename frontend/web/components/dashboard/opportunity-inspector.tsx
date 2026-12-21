"use client";

import { useId, useState } from "react";
import Link from "next/link";
import type { DashboardOpportunityItem } from "@/components/dashboard/types";
import { resolveOpportunityOutcomeToken } from "@/lib/dashboard-filters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import {
  EligibilityAssessmentTable,
  FitBreakdownCard,
} from "@/components/dashboard/inspector-details";
import { FitRadialGauge } from "@/components/dashboard/match-card";

export type InspectorTab = "inspector" | "analyze";

function sourceHost(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function DetailSection({
  title,
  meta,
  children,
}: {
  title: string;
  meta?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2.5 border-t border-[var(--border)] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          {title}
        </h4>
        {meta}
      </div>
      {children}
    </section>
  );
}

export function OpportunityInspector({
  item,
  isSaved,
  isSaving,
  isPreparing = false,
  isAssessing = false,
  onSave,
  onPrepare,
  onAssess,
  onDismiss,
  profileReturnTo = "/dashboard",
  onOpenAnalyze,
}: {
  activeTab?: InspectorTab;
  onTabChange?: (tab: InspectorTab) => void;
  item: DashboardOpportunityItem | null;
  isSaved: boolean;
  isSaving: boolean;
  isPreparing?: boolean;
  isAssessing?: boolean;
  onSave: () => void;
  onPrepare?: () => void;
  onAssess?: () => void;
  onDismiss?: () => void;
  profileReturnTo?: string;
  onOpenAnalyze?: () => void;
}) {
  const outcome = item ? resolveOpportunityOutcomeToken(item) : null;
  const [showEligibilityHelp, setShowEligibilityHelp] = useState(false);
  const eligibilityHelpId = useId();
  const showFit =
    item !== null &&
    (item.hasFitAssessment ?? Boolean(item.fit || item.fitScore > 0));
  const fitPct = item ? Math.round(item.fitScore * 100) : 0;
  const advisorHref = item?.opportunityId
    ? `/chat?opportunityId=${encodeURIComponent(item.opportunityId)}`
    : "/chat";
  const profileHref = `/profile?returnTo=${encodeURIComponent(profileReturnTo)}`;
  const host = sourceHost(item?.sourceUrl);
  const openOriginalLabel = host
    ? `Open original posting on ${host} in a new tab`
    : "Open original posting in a new tab";

  if (!item) {
    return (
      <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-10 text-center space-y-3">
        <p className="text-sm font-semibold text-[var(--ink)]">
          Select an opportunity to inspect
        </p>
        <p className="mx-auto max-w-md text-xs leading-relaxed text-[var(--ink-secondary)]">
          Choose any opportunity card to open its full requirement checklist, verbatim source quotes, profile match, and application prep.
        </p>
        {onOpenAnalyze ? (
          <div className="pt-1">
            <Button variant="secondary" size="sm" onClick={onOpenAnalyze}>
              Or analyze a URL / post
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  const allChecks = item.eligibility
    ? [
        ...item.eligibility.tier1_checks,
        ...item.eligibility.tier2_checks,
        ...item.eligibility.tier3_checks,
      ]
    : [];

  const matchedChecksCount = allChecks.filter(
    (c) => c.status === "MATCHED"
  ).length;
  const missingChecksCount = allChecks.filter(
    (c) => c.status === "MISSING" || c.status === "CONFLICT"
  ).length;
  const reviewChecksCount = allChecks.filter(
    (c) => c.status === "NEEDS_CONFIRMATION" || c.status === "UNVERIFIED"
  ).length;

  return (
    <div className="space-y-5">
      {/* 1. Visual Verdict Hero & Action Header */}
      <section className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-muted)]/60 p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {outcome ? (
                <StatusPill token={outcome.token} label={outcome.label} />
              ) : null}
              <Badge>{item.opportunityType}</Badge>
              {item.sourceName ? (
                <Badge className="uppercase">{item.sourceName}</Badge>
              ) : null}
            </div>
            <h3 className="text-lg font-semibold leading-snug text-[var(--ink)] text-balance wrap-anywhere">
              {item.title}
            </h3>
            <p className="text-xs text-[var(--ink-secondary)] wrap-anywhere">
              <strong className="font-medium text-[var(--ink)]">
                {item.organization}
              </strong>
              {" · "}
              {item.isRemote
                ? `Remote${item.location && item.location !== "Remote" ? ` (${item.location})` : ""}`
                : item.location || "On-site"}
              {" · "}
              <span className="font-mono">
                {item.deadline ? `Due ${item.deadline}` : "Rolling deadline"}
              </span>
            </p>
          </div>

          <div className="flex flex-col items-center gap-1 shrink-0">
            <FitRadialGauge percent={fitPct} assessed={showFit} size={52} />
            {showFit ? (
              <span className="text-[10px] font-medium text-[var(--ink-muted)]">
                Profile fit
              </span>
            ) : null}
          </div>
        </div>

        {/* 3-Metric Proof Strip */}
        {allChecks.length > 0 ? (
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-[8px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2.5 py-2">
              <p className="tabular-mono text-base font-semibold text-[var(--status-matched-fg)]">
                {matchedChecksCount}
              </p>
              <p className="text-[11px] font-medium text-[var(--status-matched-fg)]">
                Matches
              </p>
            </div>
            <div className="rounded-[8px] border border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)] px-2.5 py-2">
              <p className="tabular-mono text-base font-semibold text-[var(--status-confirm-fg)]">
                {reviewChecksCount}
              </p>
              <p className="text-[11px] font-medium text-[var(--status-confirm-fg)]">
                Needs review
              </p>
            </div>
            <div className="rounded-[8px] border border-[var(--status-missing-border)] bg-[var(--status-missing-bg)] px-2.5 py-2">
              <p className="tabular-mono text-base font-semibold text-[var(--status-missing-fg)]">
                {missingChecksCount}
              </p>
              <p className="text-[11px] font-medium text-[var(--status-missing-fg)]">
                Missing
              </p>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {!showFit && onAssess ? (
            <Button
              variant="primary"
              size="sm"
              disabled={isAssessing}
              onClick={onAssess}
            >
              {isAssessing ? "Checking..." : "Check Eligibility"}
            </Button>
          ) : null}

          <Button
            variant={showFit ? (isSaved ? "secondary" : "primary") : "secondary"}
            size="sm"
            disabled={isSaving}
            onClick={onSave}
          >
            {isSaved
              ? "Saved Opportunity"
              : isSaving
                ? "Saving..."
                : "Save Opportunity"}
          </Button>

          {onPrepare ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={isPreparing}
              onClick={onPrepare}
            >
              {isPreparing ? "Opening..." : "Prepare Application"}
            </Button>
          ) : null}

          {item.sourceUrl ? (
            <a
              href={item.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={openOriginalLabel}
              title={openOriginalLabel}
              className="inline-flex min-h-[30px] items-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
            >
              Open Original ↗
            </a>
          ) : null}

          <Link
            href={advisorHref}
            className="inline-flex min-h-[30px] items-center rounded-[6px] px-2.5 py-1 text-xs font-medium text-[var(--accent)] hover:bg-[var(--surface)]"
          >
            Ask AI →
          </Link>

          {onDismiss ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={onDismiss}
              aria-label={`Remove ${item.title} from list`}
              className="text-[var(--ink-muted)] hover:text-[var(--status-missing-fg)]"
            >
              Remove
            </Button>
          ) : null}
        </div>
      </section>

      {/* 2. Description */}
      <section className="space-y-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Description
        </h4>
        {item.reasoning && item.reasoning !== item.descriptionSummary ? (
          <blockquote className="rounded-[8px] border-l-2 border-[var(--accent)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--ink)]">
            {item.reasoning}
          </blockquote>
        ) : null}
        <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
          {item.descriptionSummary ||
            item.reasoning ||
            "No extended description supplied by the source feed."}
        </p>
      </section>

      {/* 3. Requirements */}
      <DetailSection title="Requirements">
        <div className="space-y-2.5 text-xs text-[var(--ink-secondary)]">
          {item.mandatorySkills.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-[var(--ink)]">
                Required skills:
              </span>
              {item.mandatorySkills.map((s) => (
                <Badge key={s}>{s}</Badge>
              ))}
            </div>
          ) : null}
          {item.preferredSkills.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-[var(--ink)]">
                Preferred skills:
              </span>
              {item.preferredSkills.map((s) => (
                <Badge key={s} tone="dashed">
                  {s}
                </Badge>
              ))}
            </div>
          ) : null}
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 pt-1">
            {item.requiredEducationLevels &&
            item.requiredEducationLevels.length > 0 ? (
              <div>
                <dt className="text-[var(--ink-muted)]">Education level</dt>
                <dd className="font-medium text-[var(--ink)]">
                  {item.requiredEducationLevels.join(", ")}
                </dd>
              </div>
            ) : null}
            {typeof item.minYearsExperience === "number" ? (
              <div>
                <dt className="text-[var(--ink-muted)]">Experience</dt>
                <dd className="font-mono font-medium text-[var(--ink)]">
                  {item.minYearsExperience}+ years
                </dd>
              </div>
            ) : null}
            {item.targetGraduationYears &&
            item.targetGraduationYears.length > 0 ? (
              <div>
                <dt className="text-[var(--ink-muted)]">Graduation years</dt>
                <dd className="font-mono font-medium text-[var(--ink)]">
                  {item.targetGraduationYears.join(", ")}
                </dd>
              </div>
            ) : null}
            {item.workAuthorizationRequired ? (
              <div>
                <dt className="text-[var(--ink-muted)]">Work authorization</dt>
                <dd className="font-medium text-[var(--ink)]">
                  {item.workAuthorizationRequired}
                </dd>
              </div>
            ) : null}
            {item.residencyRequired ? (
              <div>
                <dt className="text-[var(--ink-muted)]">Residency</dt>
                <dd className="font-medium text-[var(--ink)]">
                  {item.residencyRequired}
                </dd>
              </div>
            ) : null}
            {item.eligibleCountries && item.eligibleCountries.length > 0 ? (
              <div>
                <dt className="text-[var(--ink-muted)]">Eligible regions</dt>
                <dd className="font-medium text-[var(--ink)]">
                  {item.eligibleCountries.join(", ")}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      </DetailSection>

      {/* 4. Eligibility Assessment (Requirement Table) */}
      <DetailSection
        title="Eligibility Assessment"
        meta={
          <button
            type="button"
            aria-expanded={showEligibilityHelp}
            aria-controls={eligibilityHelpId}
            onClick={() => setShowEligibilityHelp((v) => !v)}
            className="rounded-[6px] text-[11px] font-medium text-[var(--accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            {showEligibilityHelp
              ? "Hide explanations"
              : "What do these mean?"}
          </button>
        }
      >
        {showEligibilityHelp ? (
          <div
            id={eligibilityHelpId}
            className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3 text-xs space-y-2"
          >
            <div className="space-y-1.5">
              {(
                [
                  ["MATCHED", "Eligible", "Every checkable requirement is met by your profile. Read the posting, then apply with confidence."],
                  ["NEEDS_CONFIRMATION", "Possibly eligible", "Most requirements check out, but at least one needs a detail only you can confirm — like graduation year or work authorization. Complete your profile to firm it up."],
                  ["NEEDS_CONFIRMATION", "Needs your input", "We don't have enough profile detail to judge this posting. Add missing info on your profile, then check again."],
                  ["MISSING", "Not eligible", "A verified requirement conflicts with your profile — wrong graduation window, missing must-have skill, and so on. These stay hidden from your main list but are always viewable."],
                  ["EXPIRED", "Expired", "The deadline has passed. The posting is kept for reference only."],
                ] as const
              ).map(([token, label, desc]) => (
                <div key={label} className="flex items-start gap-2">
                  <StatusPill token={token} label={label} className="mt-0.5 shrink-0" />
                  <p className="text-[var(--ink-secondary)]">{desc}</p>
                </div>
              ))}
            </div>
            <p className="border-t border-[var(--border)] pt-2 text-[11px] text-[var(--ink-muted)]">
              Eligibility answers &ldquo;can I apply?&rdquo; Profile fit answers
              &ldquo;how relevant is this to me?&rdquo; A posting can score high
              on fit and still be ineligible.
            </p>
          </div>
        ) : null}

        {outcome?.token === "NEEDS_CONFIRMATION" && item.eligibility ? (
          <div className="rounded-[8px] border border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)] p-3 text-xs text-[var(--status-confirm-fg)] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">
                Confirmation needed on your profile
              </span>
              <Link
                href={profileHref}
                className="font-semibold underline underline-offset-2"
              >
                Confirm on profile →
              </Link>
            </div>
            {item.eligibility.confirmation_prompts.length > 0 ? (
              <ul className="list-disc pl-4 space-y-0.5">
                {item.eligibility.confirmation_prompts
                  .slice(0, 3)
                  .map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {allChecks.length > 0 ? (
          <EligibilityAssessmentTable checks={allChecks} />
        ) : (
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 space-y-2.5 text-xs">
            <p className="text-[var(--ink-secondary)]">
              {item.eligibility
                ? item.eligibility.summary
                : "This catalog posting has not yet been evaluated against your profile by the deterministic eligibility engine."}
            </p>
            {onAssess ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={isAssessing}
                onClick={onAssess}
              >
                {isAssessing
                  ? "Running eligibility engine..."
                  : "Run Eligibility Check"}
              </Button>
            ) : null}
          </div>
        )}
      </DetailSection>

      {/* 5. Profile Match */}
      <DetailSection title="Profile Match">
        {item.fit ? (
          <FitBreakdownCard fit={item.fit} />
        ) : showFit ? (
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs flex items-center justify-between">
            <span className="text-[var(--ink-secondary)]">
              Profile alignment score (separate from mandatory criteria)
            </span>
            <span className="tabular-mono font-semibold text-[var(--ink)]">
              {fitPct}%
            </span>
          </div>
        ) : (
          <p className="text-xs text-[var(--ink-muted)]">
            Profile-fit breakdown becomes available once eligibility assessment runs for this opportunity.
          </p>
        )}
      </DetailSection>

      {/* 6. Deadline & Application Info */}
      <DetailSection title="Deadline & Application Information">
        <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[var(--ink-secondary)]">
              Deadline:{" "}
              <strong className="font-mono text-[var(--ink)]">
                {item.deadline ?? "Rolling / Not specified"}
              </strong>
            </span>
            <Badge mono>
              {typeof item.daysRemaining === "number"
                ? `${item.daysRemaining}d remaining`
                : item.deadlineStatus}
            </Badge>
          </div>
          {item.scamWarnings.length > 0 ? (
            <div className="rounded-[6px] border border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)] p-2.5 text-[var(--status-confirm-fg)] space-y-1">
              <p className="font-semibold">Trust &amp; safety notice</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {item.scamWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </DetailSection>

      {/* 7. Original Source */}
      <DetailSection title="Original Source">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="uppercase">{item.sourceName || "external"}</Badge>
            <StatusPill token={item.trustTier} />
            {item.publishedAt ? (
              <span className="tabular-mono text-[11px] text-[var(--ink-muted)]">
                Published {item.publishedAt.slice(0, 10)}
              </span>
            ) : null}
          </div>
          {item.sourceUrl ? (
            <a
              href={item.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={openOriginalLabel}
              title={openOriginalLabel}
              className="font-medium text-[var(--accent)] underline underline-offset-2"
            >
              Open Original Posting ↗{host ? ` (${host})` : ""}
            </a>
          ) : null}
        </div>
      </DetailSection>
    </div>
  );
}
