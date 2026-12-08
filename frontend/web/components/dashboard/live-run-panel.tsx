"use client";

import Link from "next/link";
import { useState } from "react";
import type {
  StreamErrorState,
  StreamRunStatus,
  StreamSourceItem,
  StreamStepItem,
} from "@/hooks/use-event-stream";
import type { OpportunityMatch } from "@/lib/types/stream";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InlineStatus } from "@/components/ui/inline-status";
import { LiveSteps } from "@/components/ui/live-steps";

export function LiveRunPanel({
  mode,
  status,
  steps,
  sources,
  progress,
  results,
  error,
  summaryMeta,
  open,
  onMinimize,
  onCancel,
  onRetry,
  onRetrySource,
  onDismiss,
}: {
  mode: "discover" | "collect";
  status: StreamRunStatus;
  steps: StreamStepItem[];
  sources: StreamSourceItem[];
  progress: { done: number; total: number; stage: string } | null;
  results: OpportunityMatch[];
  error: StreamErrorState | null;
  summaryMeta?: Record<string, unknown> | null;
  open: boolean;
  onMinimize: () => void;
  onCancel: () => void;
  onRetry: () => void;
  onRetrySource?: (sourceName: string) => void;
  onDismiss: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);

  if (status === "idle" || !open) {
    return null;
  }

  const isRunning = status === "connecting" || status === "streaming";
  const keywordStep = steps.find((s) => s.id === "keywords");
  const keywords = keywordStep?.detail
    ? keywordStep.detail
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean)
    : [];

  const foundCount =
    sources.length > 0
      ? sources.reduce((sum, s) => sum + s.fetched, 0)
      : progress?.total ?? results.length;
  const readCount = progress?.done ?? results.length;
  const matchedCount = results.filter(
    (r) =>
      r.eligibility?.outcome === "ELIGIBLE" ||
      r.eligibility?.outcome === "POTENTIALLY_ELIGIBLE" ||
      r.is_eligible
  ).length;
  const hiddenCount = results.filter(
    (r) => r.eligibility?.outcome === "NOT_ELIGIBLE"
  ).length;

  const eligibleStrictCount = results.filter(
    (r) => r.eligibility?.outcome === "ELIGIBLE"
  ).length;
  const reviewCount = results.filter(
    (r) =>
      r.eligibility?.outcome === "POTENTIALLY_ELIGIBLE" ||
      r.eligibility?.outcome === "NEEDS_REVIEW"
  ).length;

  const totalDurationMs = steps.reduce((sum, s) => sum + (s.durationMs ?? 0), 0);
  const durationText =
    totalDurationMs > 0
      ? totalDurationMs < 1000
        ? `${totalDurationMs}ms`
        : `${Math.round(totalDurationMs / 1000)}s`
      : null;

  // Finished summary banner
  if (status === "done") {
    const emptyRun = results.length === 0 && foundCount === 0;
    return (
      <section
        aria-label="Run summary"
        className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-semibold text-[var(--ink)]">
              {mode === "collect" ? "Live feed collection complete" : "Matching complete"}
              {durationText ? ` (${durationText})` : ""}
            </p>
            <p className="text-xs text-[var(--ink-secondary)]">
              <span className="tabular-mono font-medium text-[var(--ink)]">
                {readCount}
              </span>{" "}
              read ·{" "}
              <span className="tabular-mono font-medium text-[var(--status-matched-fg)]">
                {eligibleStrictCount}
              </span>{" "}
              eligible ·{" "}
              <span className="tabular-mono font-medium text-[var(--status-confirm-fg)]">
                {reviewCount}
              </span>{" "}
              need confirmation ·{" "}
              <span className="tabular-mono font-medium text-[var(--ink-muted)]">
                {hiddenCount}
              </span>{" "}
              hidden
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowDetails((v) => !v)}
            >
              {showDetails ? "Hide details" : "Details"}
            </Button>
            <Button variant="ghost" size="sm" onClick={onDismiss}>
              Dismiss
            </Button>
          </div>
        </div>

        {emptyRun ? (
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs text-[var(--ink-secondary)] space-y-1.5">
            <p className="font-medium text-[var(--ink)]">
              No matching postings found with your current keywords and sources.
            </p>
            <p>
              Try adding broader target role skills in{" "}
              <Link href="/profile" className="font-medium text-[var(--accent)] underline">
                Profile
              </Link>{" "}
              or enabling additional feeds on{" "}
              <Link href="/sources" className="font-medium text-[var(--accent)] underline">
                Job Sources
              </Link>
              .
            </p>
          </div>
        ) : null}

        {showDetails ? (
          <div className="border-t border-[var(--border)] pt-3 space-y-3">
            <LiveSteps steps={steps} variant="timeline" />
            {summaryMeta ? (
              <pre className="overflow-x-auto rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-3 tabular-mono text-[11px] text-[var(--ink-secondary)]">
                {JSON.stringify(summaryMeta, null, 2)}
              </pre>
            ) : null}
          </div>
        ) : null}
      </section>
    );
  }

  return (
    <section
      aria-label="Live agent run"
      aria-busy={isRunning}
      className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
    >
      {/* Panel Header */}
      <div className="border-b border-[var(--border)] bg-[var(--surface-muted)]/50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isRunning ? (
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-[4px] bg-[var(--accent)] motion-safe:animate-pulse"
            />
          ) : null}
          <h2 className="text-xs font-semibold text-[var(--ink)]">
            {isRunning
              ? mode === "collect"
                ? "Collecting & checking live jobs"
                : "Discovering & checking matches"
              : status === "stopped"
                ? "Run cancelled — partial results kept"
                : "Run ended with an error"}
          </h2>
          {progress && progress.total > 0 ? (
            <Badge mono>
              {progress.done}/{progress.total} {progress.stage}
            </Badge>
          ) : null}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isRunning ? (
            <>
              <Button variant="ghost" size="sm" onClick={onMinimize}>
                Run in background
              </Button>
              <Button variant="secondary" size="sm" onClick={onCancel}>
                Cancel
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" size="sm" onClick={onRetry}>
                Retry
              </Button>
              <Button variant="ghost" size="sm" onClick={onDismiss}>
                Dismiss
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Live 4-Counter Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] border-b border-[var(--border)] bg-[var(--canvas)]/60 text-center">
        <div className="px-3 py-2">
          <p className="tabular-mono text-sm font-semibold text-[var(--ink)]">
            {foundCount}
          </p>
          <p className="text-[11px] text-[var(--ink-secondary)]">Found</p>
        </div>
        <div className="px-3 py-2">
          <p className="tabular-mono text-sm font-semibold text-[var(--ink)]">
            {readCount}
          </p>
          <p className="text-[11px] text-[var(--ink-secondary)]">Read</p>
        </div>
        <div className="px-3 py-2">
          <p className="tabular-mono text-sm font-semibold text-[var(--status-matched-fg)]">
            {matchedCount}
          </p>
          <p className="text-[11px] text-[var(--ink-secondary)]">Matched</p>
        </div>
        <div className="px-3 py-2">
          <p className="tabular-mono text-sm font-semibold text-[var(--ink-muted)]">
            {hiddenCount}
          </p>
          <p className="text-[11px] text-[var(--ink-secondary)]">Hidden</p>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {error ? (
          <InlineStatus
            variant="error"
            title="Live run interrupted"
            message={error.message}
            actionLabel={error.retryable ? "Retry" : undefined}
            onAction={error.retryable ? onRetry : undefined}
          />
        ) : null}

        {/* Vertical Step Timeline + Live Keyword Chips */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Agent progress
            </p>
            <LiveSteps
              steps={
                steps.length > 0
                  ? steps
                  : [
                      {
                        id: "init",
                        label: "Connecting to AI agent...",
                        status: "running",
                      },
                    ]
              }
              variant="timeline"
            />
            {keywords.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-[var(--ink-muted)]">
                  Keywords:
                </span>
                {keywords.map((kw) => (
                  <Badge key={kw} tone="accent">
                    {kw}
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>

          {/* Per-Source Status Rows */}
          {sources.length > 0 ? (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Sources checked ({sources.length})
              </p>
              <div className="divide-y divide-[var(--border)] rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]/40">
                {sources.map((src) => (
                  <div
                    key={src.name}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 rounded-[4px] shrink-0 ${
                          src.error
                            ? "bg-[var(--status-missing-fg)]"
                            : "bg-[var(--status-matched-fg)]"
                        }`}
                      />
                      <span className="font-medium capitalize text-[var(--ink)] truncate">
                        {src.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {src.error ? (
                        <>
                          <span className="text-[11px] text-[var(--status-missing-fg)] truncate max-w-[180px]">
                            {src.error}
                          </span>
                          {onRetrySource ? (
                            <button
                              type="button"
                              onClick={() => onRetrySource(src.name)}
                              className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)]"
                            >
                              Retry
                            </button>
                          ) : null}
                        </>
                      ) : (
                        <Badge mono tone="accent">
                          {src.fetched} found
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

