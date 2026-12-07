"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

function formatCatalogTimestamp(iso: string | null | undefined): string {
  if (!iso) return "Not synced yet";
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(parsed));
}

function ReadinessRingMini({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const size = 38;
  const stroke = 3.25;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--surface-subtle)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center tabular-mono text-[10px] font-semibold text-[var(--ink)]">
        {clamped}%
      </span>
    </div>
  );
}

export function DashboardHeader({
  profileName,
  targetRole,
  graduationYear,
  readinessPercent,
  readinessHint,
  readinessHref = "/profile",
  lastRefreshedAt,
  activeSourcesCount,
  discovering = false,
  collecting = false,
  profileIncomplete = false,
  onDiscover,
  onCollect,
  onOpenAnalyze,
  onOpenShortcuts,
}: {
  profileName?: string | null;
  targetRole?: string | null;
  graduationYear: number;
  readinessPercent: number;
  readinessHint: string;
  readinessHref?: string;
  readinessActionLabel?: string;
  lastRefreshedAt?: string | null;
  activeSourcesCount: number;
  discovering?: boolean;
  collecting?: boolean;
  profileIncomplete?: boolean;
  onDiscover: () => void;
  onCollect: () => void;
  onOpenAnalyze: () => void;
  onOpenShortcuts: () => void;
}) {
  const firstName = profileName?.trim().split(/\s+/)[0] || null;
  const formattedRefresh = formatCatalogTimestamp(lastRefreshedAt);

  return (
    <header className="relative overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
      {/* Subtle architectural top hairline accent */}
      <div className="h-0.5 w-full bg-[var(--accent)]" aria-hidden="true" />

      <div className="p-5 sm:p-6 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        {/* Editorial Left Identity */}
        <div className="space-y-2.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[var(--ink-secondary)]">
            <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-0.5 uppercase tracking-wider font-semibold text-[10px] text-[var(--ink)]">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-[4px] bg-[var(--accent)]"
              />
              Discovery Studio
            </span>
            <span className="font-semibold text-[var(--ink)]">
              {targetRole?.trim() || "Set target role"}
            </span>
            <span aria-hidden="true" className="text-[var(--ink-muted)]">
              ·
            </span>
            <span className="tabular-mono text-[var(--ink-muted)]">
              Class of {graduationYear}
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-[var(--ink-muted)]">
              ·
            </span>
            <span className="tabular-mono text-[var(--ink-muted)]">
              {activeSourcesCount} active{" "}
              {activeSourcesCount === 1 ? "feed" : "feeds"} · Synced{" "}
              {formattedRefresh}
            </span>
          </div>

          <div className="space-y-1">
            <h1 className="font-serif-display text-3xl sm:text-4xl leading-[1.08] tracking-tight text-[var(--ink)]">
              {firstName
                ? `Curated Opportunities, ${firstName}`
                : "Curated Opportunities"}
            </h1>
            <p className="max-w-2xl text-xs sm:text-sm leading-relaxed text-[var(--ink-secondary)]">
              Every posting is checked clause-by-clause against your verified CV,
              graduation timeline, and skills — zero guesswork.
            </p>
          </div>
        </div>

        {/* Right Readiness & Action Console */}
        <div className="flex flex-col sm:flex-row sm:items-center lg:flex-col lg:items-end gap-3 shrink-0">
          {/* Compact Profile Readiness Capsule */}
          <div
            title={readinessHint}
            className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-2 w-full sm:w-auto"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ReadinessRingMini percent={readinessPercent} />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[var(--ink)] leading-tight">
                  Profile verification
                </p>
                <p className="text-[11px] text-[var(--ink-secondary)] truncate max-w-[190px]">
                  {readinessPercent === 100
                    ? "All core signals verified"
                    : "Improve match accuracy"}
                </p>
              </div>
            </div>
            {readinessPercent < 100 ? (
              <Link
                href={readinessHref}
                className="shrink-0 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-semibold text-[var(--accent)] hover:border-[var(--accent)] transition-colors"
              >
                Complete →
              </Link>
            ) : null}
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Button
              variant="primary"
              size="md"
              onClick={onDiscover}
              disabled={discovering || profileIncomplete}
              className="flex-1 sm:flex-initial min-h-[42px] sm:min-h-[36px]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                className="h-3.5 w-3.5 shrink-0"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456Z"
                />
              </svg>
              <span>{discovering ? "Matching..." : "Find For Me"}</span>
            </Button>

            <Button
              variant="secondary"
              size="md"
              onClick={onCollect}
              disabled={collecting || profileIncomplete || activeSourcesCount === 0}
              title={`Refresh catalog across ${activeSourcesCount} active source(s)`}
              className="flex-1 sm:flex-initial min-h-[42px] sm:min-h-[36px]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.85}
                className={`h-3.5 w-3.5 shrink-0 ${collecting ? "animate-spin" : ""}`}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182"
                />
              </svg>
              <span>{collecting ? "Refreshing..." : "Refresh feeds"}</span>
            </Button>

            <Button
              variant="ghost"
              size="md"
              onClick={onOpenAnalyze}
              className="min-h-[42px] sm:min-h-[36px]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.85}
                className="h-3.5 w-3.5 shrink-0"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244"
                />
              </svg>
              <span>Analyze link</span>
            </Button>

            <button
              type="button"
              onClick={onOpenShortcuts}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
              className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] text-xs font-mono text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              ?
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
