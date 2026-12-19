"use client";

import type { DashboardOpportunityItem } from "@/components/dashboard/types";
import {
  isClosingSoon,
  isNewlyCollected,
  resolveOpportunityOutcomeToken,
} from "@/lib/dashboard-filters";
import { formatSourceHost } from "@/lib/source-helpers";
import { Badge } from "@/components/ui/badge";
import { StatusPill } from "@/components/ui/status-pill";

function getOrgMonogram(org: string): string {
  const words = org.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "OP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
}

function formatCollectedWhen(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const diff = Date.now() - t;
  const day = 24 * 60 * 60 * 1000;
  if (diff < day) return "Added today";
  if (diff < 2 * day) return "Added yesterday";
  if (diff < 7 * day) return `Added ${Math.floor(diff / day)}d ago`;
  return `Added ${new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
}

export function FitRadialGauge({
  percent,
  assessed,
  size = 44,
}: {
  percent: number;
  assessed: boolean;
  size?: number;
}) {
  if (!assessed) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded-[8px] border border-dashed border-[var(--border-strong)] bg-[var(--surface-muted)] px-2.5 py-1.5 text-center shrink-0"
        title="Profile fit has not been assessed yet"
      >
        <span className="text-[10px] font-medium text-[var(--ink-muted)] whitespace-nowrap">
          Unassessed
        </span>
      </div>
    );
  }

  const clamped = Math.max(0, Math.min(100, percent));
  const strokeWidth = size >= 52 ? 4 : 3.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      title={`Profile fit: ${clamped}% (separate from mandatory eligibility)`}
      aria-label={`Profile fit ${clamped} percent`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--surface-subtle)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={clamped >= 70 ? "var(--accent)" : "var(--ink-secondary)"}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center tabular-mono font-semibold text-[var(--ink)] ${
          size >= 52 ? "text-xs" : "text-[11px]"
        }`}
      >
        {clamped}%
      </span>
    </div>
  );
}

export function MatchCard({
  item,
  selected,
  featured = false,
  isSaved,
  isSaving = false,
  isPreparing = false,
  isAssessing = false,
  isOverridden = false,
  onSelect,
  onSave,
  onPrepare,
  onAssess,
  onDismiss,
  profileHref,
}: {
  item: DashboardOpportunityItem;
  selected: boolean;
  featured?: boolean;
  isSaved: boolean;
  isSaving?: boolean;
  isPreparing?: boolean;
  isAssessing?: boolean;
  isOverridden?: boolean;
  onSelect: () => void;
  onSave: () => void;
  onPrepare?: () => void;
  onAssess?: () => void;
  onDismiss?: () => void;
  onOpenOriginal?: () => void;
  profileHref?: string;
}) {
  const { token, label } = resolveOpportunityOutcomeToken(item);
  const closingSoon = isClosingSoon(item);
  const showFit =
    item.hasFitAssessment ?? Boolean(item.fit || item.fitScore > 0);
  const fitPercent = Math.max(0, Math.min(100, Math.round(item.fitScore * 100)));
  const monogram = getOrgMonogram(item.organization);
  const workLocationLabel = item.isRemote
    ? `Remote${item.location && item.location !== "Remote" ? ` (${item.location})` : ""}`
    : item.location || "On-site";
  const host = item.sourceUrl ? formatSourceHost(item.sourceUrl) : null;
  const openOriginalLabel = host
    ? `Open original posting on ${host} in a new tab`
    : "Open original posting in a new tab";
  const isNew = isNewlyCollected(item);
  const collectedLabel = formatCollectedWhen(item.collectedAt);

  const allChecks = item.eligibility
    ? [
        ...item.eligibility.tier1_checks,
        ...item.eligibility.tier2_checks,
        ...item.eligibility.tier3_checks,
      ]
    : [];
  const matchedRulesCount = allChecks.filter(
    (c) => c.status === "MATCHED"
  ).length;
  const confirmRulesCount = allChecks.filter(
    (c) => c.status === "NEEDS_CONFIRMATION" || c.status === "UNVERIFIED"
  ).length;
  const missingRulesCount = allChecks.filter(
    (c) => c.status === "MISSING" || c.status === "CONFLICT"
  ).length;
  const ruleProofSummary =
    allChecks.length === 0
      ? null
      : missingRulesCount > 0
        ? `${missingRulesCount} blocker${missingRulesCount === 1 ? "" : "s"} · ${matchedRulesCount}/${allChecks.length} requirements met`
        : confirmRulesCount > 0
          ? `${confirmRulesCount} detail${confirmRulesCount === 1 ? "" : "s"} to check · ${matchedRulesCount}/${allChecks.length} met`
          : `${matchedRulesCount}/${allChecks.length} requirements verified`;

  const footerActions = (
    <div
      className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onSelect}
          className="min-h-[44px] lg:min-h-[36px] inline-flex items-center gap-1 rounded-[6px] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <span>Inspect requirements</span>
          <span aria-hidden="true">→</span>
        </button>

        {!showFit && onAssess ? (
          <button
            type="button"
            disabled={isAssessing}
            onClick={onAssess}
            className="min-h-[44px] lg:min-h-[36px] rounded-[6px] border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent)] transition-colors duration-150 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            {isAssessing ? "Checking..." : "Check eligibility"}
          </button>
        ) : null}

        {item.sourceUrl ? (
          <a
            href={item.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={openOriginalLabel}
            title={openOriginalLabel}
            className="inline-flex min-h-[44px] lg:min-h-[36px] items-center gap-1 rounded-[6px] px-2 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--accent)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            Open original
            <span aria-hidden="true">↗</span>
            {host ? (
              <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                {host}
              </span>
            ) : null}
          </a>
        ) : null}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={isSaving}
          onClick={onSave}
          aria-label={
            isSaved
              ? `Remove ${item.title} from saved opportunities`
              : `Save ${item.title}`
          }
          className={`min-h-[44px] lg:min-h-[36px] inline-flex items-center gap-1.5 rounded-[6px] border px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
            isSaved
              ? "border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] text-[var(--status-matched-fg)]"
              : "border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink)]"
          }`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill={isSaved ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth={1.75}
            className="h-3.5 w-3.5 shrink-0"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0Z"
            />
          </svg>
          <span>{isSaved ? "Saved" : isSaving ? "Saving..." : "Save"}</span>
        </button>

        {onPrepare ? (
          <button
            type="button"
            disabled={isPreparing}
            onClick={onPrepare}
            className="min-h-[44px] lg:min-h-[36px] rounded-[6px] bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors duration-150 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            {isPreparing ? "Opening..." : "Prepare application"}
          </button>
        ) : null}

        {onDismiss ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss();
            }}
            aria-label={`Remove ${item.title} from list`}
            title="Remove from list"
            className="min-h-[44px] lg:min-h-[36px] inline-flex items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:border-[var(--status-missing-border)] hover:text-[var(--status-missing-fg)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              className="h-3.5 w-3.5"
            >
              <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
            </svg>
          </button>
        ) : null}
      </div>
    </div>
  );

  if (featured) {
    return (
      <article
        id={`opp-card-${item.id}`}
        role="option"
        aria-selected={selected}
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={(e) => {
          if ((e.target as HTMLElement).closest("button, a, input, select, textarea, [role='button']")) {
            return;
          }
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect();
          }
        }}
        className={`@container group overflow-hidden rounded-[12px] border cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
          selected
            ? "border-[var(--accent)] bg-[var(--surface)] ring-1 ring-[var(--accent)]"
            : "border-[var(--status-matched-border)] bg-[var(--surface)] hover:border-[var(--accent)]"
        }`}
      >
        {/* Top Accent Ribbon */}
        <div
          className="h-1 w-full bg-[var(--accent)]"
          aria-hidden="true"
        />

        <div className="p-4 lg:p-5 grid gap-4 @lg:grid-cols-[1.45fr_1fr] items-stretch">
          {/* Editorial Left Story */}
          <div className="flex flex-col justify-between gap-4 min-w-0">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-[6px] bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  <svg className="h-3 w-3 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <path d="M8 1.5 9.8 5.2l4.1.6-3 2.9.7 4.1L8 10.9l-3.6 1.9.7-4.1-3-2.9 4.1-.6L8 1.5Z" />
                  </svg>
                  Top Spotlight Match
                </span>
                <StatusPill token={token} label={label} />
                {closingSoon && typeof item.daysRemaining === "number" ? (
                  <StatusPill
                    token="CLOSING_SOON"
                    mono
                    label={`${item.daysRemaining}d left`}
                  />
                ) : (
                  <Badge mono>
                    {item.deadline ? item.deadline : "Rolling"}
                  </Badge>
                )}
                {item.sourceName ? (
                  <Badge className="uppercase">{item.sourceName}</Badge>
                ) : null}
                {isNew ? <Badge tone="accent">New</Badge> : null}
              </div>

              <div className="flex items-start gap-3.5">
                <span
                  aria-hidden="true"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] font-mono text-xs font-semibold text-[var(--ink)]"
                >
                  {monogram}
                </span>
                <div className="min-w-0 flex-1">
                  <h3
                    title={item.title}
                    className="text-base sm:text-lg font-semibold text-[var(--ink)] leading-snug line-clamp-2 text-balance wrap-anywhere group-hover:text-[var(--accent)] transition-colors duration-150"
                  >
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--ink-secondary)] truncate">
                    <span className="font-semibold text-[var(--ink)]">
                      {item.organization}
                    </span>
                    {" · "}
                    {item.opportunityType}
                    {" · "}
                    {workLocationLabel}
                  </p>
                  {collectedLabel ? (
                    <p className="mt-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
                      {collectedLabel}
                    </p>
                  ) : null}
                </div>
              </div>

              {item.reasoning ? (
                <p className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-2 text-xs leading-relaxed text-[var(--ink-secondary)] text-pretty wrap-anywhere line-clamp-3">
                  {item.reasoning}
                </p>
              ) : null}
            </div>

            {footerActions}
          </div>

          {/* Right Signal Studio Inset */}
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]/60 p-4 flex flex-col justify-between gap-4 min-w-0">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Profile fit
                </p>
                <p className="text-xs font-medium text-[var(--ink)]">
                  {showFit
                    ? fitPercent >= 75
                      ? "Strong skill & requirement overlap"
                      : "Partial skill alignment"
                    : "Pending live AI assessment"}
                </p>
                <p className="text-[11px] text-[var(--ink-secondary)]">
                  Click anywhere to read verbatim source evidence.
                </p>
              </div>
              <FitRadialGauge
                percent={fitPercent}
                assessed={showFit}
                size={54}
              />
            </div>

            <div className="space-y-2 border-t border-[var(--border)] pt-3">
              <p className="text-[11px] font-medium text-[var(--ink-secondary)]">
                Skills &amp; credentials
              </p>
              {item.matchedSkills.length > 0 || item.missingSkills.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.matchedSkills.slice(0, 4).map((skill) => (
                    <Badge key={`m-${skill}`} tone="accent">
                      ✓ {skill}
                    </Badge>
                  ))}
                  {item.missingSkills.slice(0, 3).map((skill) => (
                    <Badge key={`g-${skill}`} tone="dashed">
                      + {skill}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Open requirement inspector to review checklist details.
                </p>
              )}
              {item.missingSkills.length > 0 && profileHref ? (
                <a
                  href={profileHref}
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 rounded-[6px] text-[11px] font-medium text-[var(--accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  Add missing skills to profile →
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      id={`opp-card-${item.id}`}
      role="option"
      aria-selected={selected}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).closest("button, a, input, select, textarea, [role='button']")) {
          return;
        }
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`@container group flex h-full flex-col justify-between rounded-[12px] border p-4 lg:p-5 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
        selected
          ? "border-[var(--accent)] bg-[var(--surface)] ring-1 ring-[var(--accent)]"
          : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]"
      }`}
    >
      <div className="space-y-3 min-w-0">
        {/* Card Header: Org Monogram + Role Identity + Radial Fit Ring */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] font-mono text-xs font-semibold text-[var(--ink-secondary)]"
            >
              {monogram}
            </span>
            <div className="min-w-0 flex-1">
              <h3
                title={item.title}
                className="text-base font-semibold text-[var(--ink)] leading-snug line-clamp-2 text-balance wrap-anywhere group-hover:text-[var(--accent)] transition-colors duration-150"
              >
                {item.title}
              </h3>
              <p className="mt-1 text-xs text-[var(--ink-secondary)] truncate">
                <span className="font-medium text-[var(--ink)]">
                  {item.organization}
                </span>
                {" · "}
                {item.opportunityType}
                {" · "}
                {workLocationLabel}
              </p>
              {collectedLabel ? (
                <p className="mt-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
                  {collectedLabel}
                </p>
              ) : null}
            </div>
          </div>

          <FitRadialGauge percent={fitPercent} assessed={showFit} size={44} />
        </div>

        {/* Signal Badges */}
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill token={token} label={label} />
          {closingSoon && typeof item.daysRemaining === "number" ? (
            <StatusPill
              token="CLOSING_SOON"
              mono
              label={`${item.daysRemaining}d left`}
            />
          ) : (
            <Badge mono>{item.deadline ? item.deadline : "Rolling"}</Badge>
          )}
          {item.sourceName ? (
            <Badge className="uppercase">{item.sourceName}</Badge>
          ) : null}
          {isNew ? <Badge tone="accent">New</Badge> : null}
          {ruleProofSummary ? (
            <Badge mono tone={missingRulesCount > 0 ? "dashed" : "neutral"}>
              {ruleProofSummary}
            </Badge>
          ) : null}
          {isOverridden ? <Badge tone="dashed">Shown</Badge> : null}
        </div>

        {/* Evidence Quote Verdict */}
        {item.reasoning ? (
          <p className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-2 line-clamp-2 text-xs leading-relaxed text-[var(--ink-secondary)] text-pretty wrap-anywhere transition-colors duration-150">
            {item.reasoning}
          </p>
        ) : null}

        {/* Visual Skill Alignment Chips */}
        {item.matchedSkills.length > 0 || item.missingSkills.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {item.matchedSkills.slice(0, 3).map((skill) => (
              <Badge key={`m-${skill}`} tone="accent" className="max-w-full truncate">
                ✓ {skill}
              </Badge>
            ))}
            {item.missingSkills.slice(0, 2).map((skill) => (
              <Badge key={`g-${skill}`} tone="dashed" className="max-w-full truncate">
                + {skill}
              </Badge>
            ))}
          </div>
        ) : null}

        {item.missingSkills.length > 0 && profileHref ? (
          <a
            href={profileHref}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 rounded-[6px] text-[11px] font-medium text-[var(--accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            Add missing skills to profile →
          </a>
        ) : null}
      </div>

      {/* Card Action Footer */}
      <div className="mt-4">{footerActions}</div>
    </article>
  );
}
