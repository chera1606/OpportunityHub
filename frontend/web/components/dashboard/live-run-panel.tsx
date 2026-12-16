"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type {
  StreamErrorState,
  StreamRunStatus,
  StreamSourceItem,
  StreamStepItem,
} from "@/hooks/use-event-stream";
import type { OpportunityMatch } from "@/lib/types/stream";
import { InlineStatus } from "@/components/ui/inline-status";
import { StatusPill, type StatusToken } from "@/components/ui/status-pill";

function matchOutcomeToken(match: OpportunityMatch): {
  token: StatusToken;
  label: string;
} {
  const outcome = match.eligibility?.outcome;
  if (outcome === "ELIGIBLE" || match.is_eligible) {
    return { token: "MATCHED", label: "Eligible" };
  }
  if (
    outcome === "POTENTIALLY_ELIGIBLE" ||
    outcome === "NEEDS_REVIEW"
  ) {
    return { token: "NEEDS_CONFIRMATION", label: "Needs confirmation" };
  }
  if (match.deadline_status === "EXPIRED") {
    return { token: "EXPIRED", label: "Expired" };
  }
  return { token: "MISSING", label: "Not eligible" };
}

function matchFitPercent(match: OpportunityMatch): number | null {
  const score = match.fit?.score ?? match.relevance_score;
  if (typeof score !== "number" || !Number.isFinite(score) || score <= 0) {
    return null;
  }
  return Math.max(0, Math.min(100, Math.round(score <= 1 ? score * 100 : score)));
}

function formatElapsed(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function formatStepDuration(durationMs?: number): string | null {
  if (!durationMs || durationMs <= 0) return null;
  if (durationMs < 1000) return `${durationMs}ms`;
  return `${(durationMs / 1000).toFixed(1)}s`;
}

function useAnimatedNumber(target: number, duration = 500): number {
  const [display, setDisplay] = useState(0);
  const fromRef = useRef(0);
  useEffect(() => {
    const from = fromRef.current;
    fromRef.current = target;
    if (from === target) return;
    let raf = 0;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const start = performance.now();
    const tick = (now: number) => {
      if (reduce) {
        setDisplay(target);
        return;
      }
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(from + (target - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return display;
}

function AnimatedCount({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const display = useAnimatedNumber(value, 600);
  return <span className={className}>{display}</span>;
}

function sourceMonogram(name: string): string {
  const words = name.trim().split(/[\s\-_]+/).filter(Boolean);
  if (words.length === 0) return "SO";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
}

function SourceDrum({
  src,
  index,
  isLatest,
}: {
  src: StreamSourceItem;
  index: number;
  isLatest: boolean;
}) {
  return (
    <li className="live-rise" style={{ animationDelay: `${index * 80}ms` }}>
      <div
        className={`flex h-full flex-col rounded-[12px] border p-3.5 transition-shadow ${
          src.error
            ? "border-[var(--status-missing-border)] bg-[var(--status-missing-bg)]/50"
            : isLatest
              ? "border-[var(--status-matched-border)] bg-[var(--surface)] shadow-[0_0_0_1px_var(--status-matched-border)]"
              : "border-[var(--border)] bg-[var(--surface)]"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[var(--accent-soft)] font-mono text-[10px] font-semibold text-[var(--accent)]"
          >
            {sourceMonogram(src.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold capitalize text-[var(--ink)]">
              {src.name}
            </p>
            <p className="text-[10px] text-[var(--ink-muted)]">
              {src.error ? "unreachable — skipped" : "haul reported"}
            </p>
          </div>
          <span
            aria-hidden="true"
            className={`h-2 w-2 shrink-0 rounded-[6px] ${
              src.error
                ? "bg-[var(--status-missing-fg)]"
                : "bg-[var(--status-matched-fg)]"
            }`}
          />
        </div>
        <div className="mt-3 flex items-baseline gap-1.5">
          {src.error ? (
            <span className="font-mono text-2xl font-semibold leading-none text-[var(--status-missing-fg)]">
              !
            </span>
          ) : (
            <>
              <AnimatedCount
                value={src.fetched}
                className="font-mono text-[28px] font-semibold leading-none tabular-nums text-[var(--ink)]"
              />
              <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                postings
              </span>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

function truncate(text: string, max = 90): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

const RING_CIRCUMFERENCE = 2 * Math.PI * 15.5;

function ringTone(pct: number | null): string {
  if (pct === null) return "var(--border-strong)";
  if (pct >= 75) return "var(--accent)";
  if (pct >= 50) return "#b45309";
  return "var(--border-strong)";
}

function FitRing({ pct, size = 38 }: { pct: number | null; size?: number }) {
  const shown = pct ?? 0;
  const offset = RING_CIRCUMFERENCE * (1 - shown / 100);
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox="0 0 38 38" className="-rotate-90">
        <circle
          cx="19"
          cy="19"
          r="15.5"
          fill="none"
          stroke="var(--border)"
          strokeWidth="4"
        />
        <circle
          cx="19"
          cy="19"
          r="15.5"
          fill="none"
          stroke={ringTone(pct)}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <span
        className="absolute font-mono font-semibold text-[var(--ink)]"
        style={{ fontSize: size <= 30 ? 8 : 10 }}
      >
        {pct ?? "—"}
      </span>
    </span>
  );
}

function MatchWireRow({
  match,
  highlight = false,
}: {
  match: OpportunityMatch;
  highlight?: boolean;
}) {
  const outcome = matchOutcomeToken(match);
  const fitPct = matchFitPercent(match);
  const title = (
    <span className="truncate text-xs font-semibold text-[var(--ink)]">
      {match.title}
    </span>
  );
  const metaParts = [
    match.organization,
    match.source_name,
    match.days_remaining != null && match.days_remaining > 0
      ? `closes in ${match.days_remaining}d`
      : null,
  ].filter(Boolean);
  return (
    <li
      className={`live-rise flex items-center gap-3 rounded-[8px] border bg-[var(--surface)] px-3 py-2.5 transition-colors ${
        highlight
          ? "border-[var(--status-matched-border)] shadow-[0_0_0_1px_var(--status-matched-border)]"
          : "border-[var(--border)]"
      }`}
    >
      <FitRing pct={fitPct} />
      <div className="min-w-0 flex-1">
        {match.source_url ? (
          <a
            href={match.source_url}
            target="_blank"
            rel="noreferrer"
            className="block hover:underline"
            aria-label={`Open ${match.title} at source`}
          >
            {title}
          </a>
        ) : (
          title
        )}
        <p className="truncate text-[11px] text-[var(--ink-muted)]">
          {metaParts.join(" · ")}
        </p>
      </div>
      <StatusPill token={outcome.token} label={outcome.label} className="shrink-0" />
    </li>
  );
}

function ConsoleButton({
  children,
  onClick,
  strong = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  strong?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-[32px] items-center rounded-[8px] px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-panel-fg)] ${
        strong
          ? "bg-[var(--ink-panel-fg)] text-[var(--ink-panel)] hover:opacity-90"
          : "border border-[var(--ink-panel-frame)] text-[var(--ink-panel-fg)] hover:bg-[var(--ink-panel-frame)]"
      }`}
    >
      {children}
    </button>
  );
}

function AgentLog({ steps }: { steps: StreamStepItem[] }) {
  if (steps.length === 0) {
    return (
      <div className="flex items-center gap-2.5 rounded-[8px] border border-dashed border-[var(--border-strong)] px-3.5 py-3">
        <span className="h-1.5 w-1.5 rounded-[6px] bg-[var(--border-strong)] motion-safe:animate-pulse" />
        <p className="text-xs text-[var(--ink-muted)]">
          Connecting to the agent…
        </p>
      </div>
    );
  }
  return (
    <ol className="space-y-0">
      {steps.map((step, i) => {
        const isLast = i === steps.length - 1;
        const dur = formatStepDuration(step.durationMs);
        return (
          <li key={`${step.id}-${i}`} className="relative flex gap-3 pb-3.5">
            {!isLast ? (
              <span
                aria-hidden="true"
                className="absolute left-[4px] top-5 h-[calc(100%-12px)] w-px bg-[var(--border)]"
              />
            ) : null}
            <span
              aria-hidden="true"
              className={`mt-1 h-2 w-2 shrink-0 rounded-[6px] border ${
                step.status === "done"
                  ? "border-[var(--accent)] bg-[var(--accent)]"
                  : step.status === "error"
                    ? "border-[var(--status-missing-fg)] bg-[var(--status-missing-bg)]"
                    : "border-[var(--accent)] bg-[var(--status-matched-bg)] motion-safe:animate-pulse"
              }`}
            />
            <div className="min-w-0 flex-1">
              <p
                className={`text-xs leading-snug ${
                  step.status === "running"
                    ? "font-medium text-[var(--ink)]"
                    : "text-[var(--ink-secondary)]"
                }`}
              >
                {step.label}
              </p>
              {step.detail ? (
                <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--ink-muted)]">
                  {truncate(step.detail, 80)}
                </p>
              ) : null}
            </div>
            {dur ? (
              <span className="mt-0.5 shrink-0 font-mono text-[10px] tabular-nums text-[var(--ink-muted)]">
                {dur}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function JourneySegments({ steps }: { steps: StreamStepItem[] }) {
  const segments =
    steps.length > 0
      ? steps.slice(-6)
      : [{ id: "connecting", label: "", status: "running" as const }];
  return (
    <div>
      <div className="flex gap-1">
        {segments.map((step, i) => {
          const isLive = step.status === "running";
          const isDone = step.status === "done";
          const isError = step.status === "error";
          return (
            <div
              key={`${step.id}-${i}`}
              className="relative h-1 flex-1 overflow-hidden rounded-[6px] bg-[var(--ink-panel-frame)]"
            >
              <div
                className={`absolute inset-0 origin-left rounded-[6px] transition-transform duration-500 ease-out ${
                  isError
                    ? "bg-[var(--ink-panel-danger)]"
                    : isDone || isLive
                      ? "bg-[var(--ink-panel-fg)]"
                      : ""
                }`}
                style={{
                  transform: isDone || isError ? "scaleX(1)" : isLive ? "scaleX(.55)" : "scaleX(0)",
                }}
              />
              {isLive ? (
                <span className="live-seg-sheen absolute inset-y-0 w-1/4 bg-[var(--ink-panel-matched)]" />
              ) : null}
            </div>
          );
        })}
      </div>
      {steps.length > 0 ? (
        <div className="mt-2 flex justify-between gap-2">
          {segments.map((step, i) => (
            <span
              key={`lbl-${step.id}-${i}`}
              className={`truncate font-mono text-[9px] uppercase tracking-[0.08em] ${
                step.status === "running"
                  ? "font-semibold text-[var(--ink-panel-fg)]"
                  : "text-[var(--ink-panel-muted)]"
              }`}
            >
              {truncate(step.label, 22)}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function LiveRunPanel({
  mode,
  status,
  steps,
  sources,
  expectedSources = [],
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
  expectedSources?: string[];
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
  const [elapsedSec, setElapsedSec] = useState(0);

  const runActive = status === "connecting" || status === "streaming";

  const [prevRunActive, setPrevRunActive] = useState(runActive);
  if (prevRunActive !== runActive) {
    setPrevRunActive(runActive);
    if (!runActive) setElapsedSec(0);
  }

  useEffect(() => {
    if (!runActive) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [runActive]);

  const animatedReadCount = useAnimatedNumber(
    progress?.done ?? results.length,
    450
  );

  if (status === "idle" || !open) {
    return null;
  }

  const isRunning = runActive;
  const isCollect = mode === "collect";
  const foundCount =
    sources.length > 0
      ? sources.reduce((sum, s) => sum + s.fetched, 0)
      : progress?.total ?? results.length;
  const readCount = progress?.done ?? results.length;
  const eligibleStrictCount = results.filter(
    (r) => r.eligibility?.outcome === "ELIGIBLE"
  ).length;
  const reviewCount = results.filter(
    (r) =>
      r.eligibility?.outcome === "POTENTIALLY_ELIGIBLE" ||
      r.eligibility?.outcome === "NEEDS_REVIEW"
  ).length;
  const hiddenCount = results.filter(
    (r) => r.eligibility?.outcome === "NOT_ELIGIBLE"
  ).length;
  const matchedCount = eligibleStrictCount + reviewCount;

  const totalDurationMs = steps.reduce((sum, s) => sum + (s.durationMs ?? 0), 0);
  const durationText =
    totalDurationMs > 0 ? formatStepDuration(totalDurationMs) : null;

  const recentMatches = results.slice(-5).reverse();
  const topMatches = [...results]
    .sort((a, b) => (b.relevance_score ?? 0) - (a.relevance_score ?? 0))
    .slice(0, 3);

  const indexedCount =
    typeof summaryMeta?.indexed_count === "number"
      ? summaryMeta.indexed_count
      : null;

  // ---- shared console chrome ----
  const consoleShell = (children: React.ReactNode) => (
    <div className="relative overflow-hidden bg-[var(--ink-panel)] text-[var(--ink-panel-fg)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(120% 160% at 85% -20%, rgba(159,216,174,0.12), transparent 55%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, transparent 0 3px, rgba(244,241,234,0.015) 3px 4px)",
        }}
      />
      <div className="relative">{children}</div>
    </div>
  );

  // ---- finished summary ----
  if (status === "done") {
    const emptyRun = results.length === 0 && foundCount === 0;
    const metaNum = (key: string): number | null =>
      typeof summaryMeta?.[key] === "number"
        ? (summaryMeta[key] as number)
        : null;
    const fetchedN = metaNum("fetched_count");
    const skippedN = metaNum("skipped_existing");
    const sourceErrorN = Array.isArray(summaryMeta?.source_errors)
      ? summaryMeta.source_errors.length
      : null;
    const doneTitle =
      mode === "collect"
        ? indexedCount != null && indexedCount > 0
          ? `${indexedCount} new ${indexedCount === 1 ? "listing" : "listings"} indexed.`
          : "Listings refreshed."
        : matchedCount > 0
          ? `${matchedCount} ${matchedCount === 1 ? "match" : "matches"} worth your time.`
          : "Run complete — nothing matched this time.";
    return (
      <section
        aria-label="Run summary"
        className="overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]"
      >
        {consoleShell(
          <div className="px-5 pb-5 pt-6">
            <span className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-panel-matched)]">
              <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[4px] bg-[var(--ink-panel-matched)] text-[8px] font-bold text-[var(--ink-panel)]">
                ✓
              </span>
              {mode === "collect" ? "Refresh complete" : "Run complete"}
              {durationText ? ` · ${durationText}` : ""}
            </span>
            <h2 className="font-serif-display mt-3 text-[34px] italic leading-[1.02] tracking-[-0.01em] sm:text-[44px]">
              {doneTitle}
            </h2>
            <div className="mt-4 flex flex-wrap gap-x-8 gap-y-2 font-mono text-[11px] text-[var(--ink-panel-muted)]">
              {mode === "collect" ? (
                <>
                  <span>
                    <b className="font-semibold text-[var(--ink-panel-fg)]">
                      {fetchedN ?? foundCount}
                    </b>{" "}
                    fetched
                  </span>
                  <span>
                    <b className="font-semibold text-[var(--ink-panel-matched)]">
                      {indexedCount ?? readCount}
                    </b>{" "}
                    new
                  </span>
                  <span>
                    <b className="font-semibold text-[var(--ink-panel-fg)]">
                      {skippedN ?? "—"}
                    </b>{" "}
                    already known
                  </span>
                  {sourceErrorN != null && sourceErrorN > 0 ? (
                    <span>
                      <b className="font-semibold text-[var(--ink-panel-danger)]">
                        {sourceErrorN}
                      </b>{" "}
                      source{sourceErrorN === 1 ? "" : "s"} failed
                    </span>
                  ) : null}
                </>
              ) : (
                <>
                  <span>
                    <b className="font-semibold text-[var(--ink-panel-fg)]">
                      {readCount}
                    </b>{" "}
                    verified
                  </span>
                  <span>
                    <b className="font-semibold text-[var(--ink-panel-matched)]">
                      {eligibleStrictCount}
                    </b>{" "}
                    eligible
                  </span>
                  <span>
                    <b className="font-semibold text-[var(--ink-panel-confirm)]">
                      {reviewCount}
                    </b>{" "}
                    confirm
                  </span>
                  <span>
                    <b className="font-semibold text-[var(--ink-panel-fg)]">
                      {hiddenCount}
                    </b>{" "}
                    filtered
                  </span>
                </>
              )}
            </div>
            <div className="mt-5 flex items-center gap-2">
              <ConsoleButton onClick={() => setShowDetails((v) => !v)}>
                {showDetails ? "Hide details" : "Details"}
              </ConsoleButton>
              <ConsoleButton strong onClick={onDismiss}>
                Dismiss
              </ConsoleButton>
            </div>
          </div>
        )}

        <div className="space-y-4 p-4 sm:p-5">
          {emptyRun ? (
            <div className="space-y-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs text-[var(--ink-secondary)]">
              <p className="font-medium text-[var(--ink)]">
                No matching postings found with your current keywords and
                sources.
              </p>
              <p>
                Try adding broader target role skills in{" "}
                <Link
                  href="/profile"
                  className="font-medium text-[var(--accent)] underline"
                >
                  Profile
                </Link>{" "}
                or enabling additional feeds on{" "}
                <Link
                  href="/sources"
                  className="font-medium text-[var(--accent)] underline"
                >
                  Job Sources
                </Link>
                .
              </p>
            </div>
          ) : null}

          {topMatches.length > 0 ? (
            <div>
              <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                Top matches this run
              </p>
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {topMatches.map((m) => (
                  <MatchWireRow
                    key={m.opportunity_id ?? `${m.title}-${m.organization}`}
                    match={m}
                  />
                ))}
              </ul>
            </div>
          ) : null}

          {showDetails ? (
            <div className="space-y-3 border-t border-[var(--border)] pt-3">
              <AgentLog steps={steps} />
              {summaryMeta ? (
                <pre className="overflow-x-auto rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-3 font-mono text-[11px] text-[var(--ink-secondary)]">
                  {JSON.stringify(summaryMeta, null, 2)}
                </pre>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    );
  }

  // ---- live / stopped / error ----
  const runningStep = [...steps]
    .reverse()
    .find((s) => s.status === "running");
  const lastStep = steps.length > 0 ? steps[steps.length - 1] : null;

  const stageTitle = isRunning
    ? (runningStep?.label ??
      progress?.stage ??
      (mode === "collect"
        ? "Refreshing listings"
        : "Finding your matches"))
    : status === "stopped"
      ? "Run cancelled"
      : "Run interrupted";

  const stageSub = isRunning
    ? mode === "collect"
      ? `pulling postings from ${sources.length > 0 ? `${sources.length} ` : ""}sources`
      : `checking ${readCount}${progress && progress.total > 0 ? ` of ${progress.total}` : ""} postings against your profile`
    : status === "stopped"
      ? "partial results were kept"
      : "the stream ended before completion";

  const latestMatch = results.length > 0 ? results[results.length - 1] : null;
  const latestMatchFit = latestMatch ? matchFitPercent(latestMatch) : null;
  const latestMatchOutcome = latestMatch
    ? matchOutcomeToken(latestMatch)
    : null;
  const latestSource =
    mode === "collect" && sources.length > 0
      ? sources[sources.length - 1]
      : null;

  const ticker = latestMatch
    ? {
        node: (
          <>
            <b className="font-semibold text-[var(--ink-panel-fg)]">
              {latestMatch.title}
            </b>{" "}
            @ {latestMatch.organization}
            {latestMatchFit !== null ? ` — fit ${latestMatchFit}%` : ""}
            {latestMatchOutcome ? (
              <>
                {" "}
                ·{" "}
                <span
                  className={
                    latestMatchOutcome.token === "MATCHED"
                      ? "text-[var(--ink-panel-matched)]"
                      : "text-[var(--ink-panel-muted)]"
                  }
                >
                  {latestMatchOutcome.label.toLowerCase()}
                </span>
              </>
            ) : null}
          </>
        ),
      }
    : latestSource
      ? {
          node: latestSource.error ? (
            <>
              <b className="font-semibold text-[var(--ink-panel-fg)]">
                {latestSource.name}
              </b>{" "}
              unreachable — skipped, trying the rest
            </>
          ) : (
            <>
              <b className="font-semibold text-[var(--ink-panel-fg)]">
                {latestSource.name}
              </b>{" "}
              delivered{" "}
              <b className="font-semibold text-[var(--ink-panel-matched)]">
                {latestSource.fetched}
              </b>{" "}
              {latestSource.fetched === 1 ? "posting" : "postings"}
            </>
          ),
        }
      : lastStep
      ? {
          node: (
            <>
              {lastStep.label}
              {lastStep.detail ? ` — ${truncate(lastStep.detail, 70)}` : ""}
            </>
          ),
        }
      : { node: <>Connecting to the agent…</> };

  const statusDotClass = isRunning
    ? "bg-[var(--ink-panel-fg)]"
    : status === "stopped"
      ? "bg-[var(--ink-panel-confirm)]"
      : "bg-[var(--ink-panel-danger)]";

  return (
    <section
      aria-label="Live agent run"
      aria-busy={isRunning}
      className="overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]"
    >
      {consoleShell(
        <div className="px-5 pb-5 pt-5">
          {/* top row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                {isRunning ? (
                  <>
                    <span className="absolute inline-flex h-full w-full rounded-[6px] bg-[var(--ink-panel-fg)] opacity-40 motion-safe:animate-ping" />
                    <span
                      className={`relative inline-flex h-2.5 w-2.5 rounded-[6px] ${statusDotClass}`}
                    />
                  </>
                ) : (
                  <span
                    className={`inline-flex h-2.5 w-2.5 rounded-[6px] ${statusDotClass}`}
                  />
                )}
              </span>
              <span className="truncate font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-panel-muted)]">
                {mode === "collect" ? "Agent run · refresh" : "Agent run · discover"}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {isRunning ? (
                <>
                  <ConsoleButton onClick={onMinimize}>
                    Run in background
                  </ConsoleButton>
                  <ConsoleButton strong onClick={onCancel}>
                    Cancel
                  </ConsoleButton>
                </>
              ) : (
                <>
                  <ConsoleButton onClick={onRetry}>Retry</ConsoleButton>
                  <ConsoleButton strong onClick={onDismiss}>
                    Dismiss
                  </ConsoleButton>
                </>
              )}
            </div>
          </div>

          {/* hero: serif stage + counter */}
          <div className="mt-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <div className="min-w-0">
              <h2 className="font-serif-display text-[30px] italic leading-[1.02] tracking-[-0.01em] sm:text-[40px]">
                {stageTitle}
                {isRunning ? (
                  <span
                    aria-hidden="true"
                    className="live-caret ml-1 inline-block h-[0.85em] w-[2px] translate-y-[0.08em] bg-[var(--ink-panel-matched)]"
                  />
                ) : null}
              </h2>
              <p className="mt-2 font-mono text-[11px] text-[var(--ink-panel-muted)]">
                {stageSub}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <div className="font-mono text-[44px] font-semibold leading-none tabular-nums tracking-[-0.03em] sm:text-[52px]">
                {animatedReadCount}
                {progress && progress.total > 0 ? (
                  <span className="ml-1 text-[20px] font-medium text-[var(--ink-panel-muted)]">
                    / {progress.total}
                  </span>
                ) : null}
              </div>
              <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--ink-panel-muted)]">
                {mode === "collect" ? "postings collected" : "postings verified"}
              </div>
            </div>
          </div>

          {/* journey segments */}
          <div className="mt-5">
            <JourneySegments steps={steps} />
          </div>

          {/* Live Source Collector Radar (visible immediately while agents gather postings) */}
          {isRunning && expectedSources.length > 0 ? (
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--ink-panel-muted)]">
                <span>Live collector nodes ({expectedSources.length})</span>
                <span>{sources.length} reported</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {expectedSources.slice(0, 8).map((srcName) => {
                  const reported = sources.find(
                    (s) => s.name.toLowerCase() === srcName.toLowerCase()
                  );
                  return (
                    <div
                      key={srcName}
                      className={`rounded-[8px] border px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                        reported?.error
                          ? "border-[var(--status-missing-border)] bg-black/25 text-[var(--ink-panel-danger)]"
                          : reported
                            ? "border-[var(--ink-panel-matched)]/40 bg-black/25 text-[var(--ink-panel-fg)]"
                            : "border-[var(--ink-panel-frame)] bg-black/15 text-[var(--ink-panel-muted)]"
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            reported?.error
                              ? "bg-[var(--ink-panel-danger)]"
                              : reported
                                ? "bg-[var(--ink-panel-matched)]"
                                : "bg-[var(--ink-panel-matched)] motion-safe:animate-ping"
                          }`}
                        />
                        <span className="truncate font-medium">{srcName}</span>
                      </div>
                      <span className="font-mono text-[10px] shrink-0">
                        {reported?.error
                          ? "err"
                          : reported
                            ? `+${reported.fetched ?? 0}`
                            : "scan"}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="h-1 w-full rounded-full overflow-hidden bg-black/25">
                <div className="h-full w-1/3 rounded-full bg-[var(--ink-panel-matched)] live-progress-indeterminate" />
              </div>
            </div>
          ) : null}

          {/* narration ticker */}
          <div className="mt-4 flex min-h-[22px] items-center gap-2.5 border-t border-[var(--ink-panel-frame)] pt-3.5">
            <span
              aria-hidden="true"
              className={`h-[5px] w-[5px] shrink-0 rounded-[2px] ${
                isRunning
                  ? "bg-[var(--ink-panel-matched)] motion-safe:animate-pulse"
                  : "bg-[var(--ink-panel-muted)]"
              }`}
            />
            <p className="truncate font-mono text-[11.5px] text-[var(--ink-panel-muted)]">
              {ticker.node}
            </p>
          </div>

          {/* stats */}
          <div className="mt-3.5 flex flex-wrap gap-x-7 gap-y-1.5 pb-1 font-mono text-[11px] text-[var(--ink-panel-muted)]">
            <span>
              <b className="font-semibold text-[var(--ink-panel-fg)]">
                {foundCount}
              </b>{" "}
              found
            </span>
            <span>
              <b className="font-semibold text-[var(--ink-panel-matched)]">
                {matchedCount}
              </b>{" "}
              matched
            </span>
            <span>
              <b className="font-semibold text-[var(--ink-panel-confirm)]">
                {reviewCount}
              </b>{" "}
              confirm
            </span>
            <span>
              <b className="font-semibold text-[var(--ink-panel-fg)]">
                {hiddenCount}
              </b>{" "}
              hidden
            </span>
            <span className="ml-auto tabular-nums">
              <b className="font-semibold text-[var(--ink-panel-fg)]">
                {formatElapsed(elapsedSec)}
              </b>{" "}
              elapsed
            </span>
          </div>
        </div>
      )}

      {/* light working surface */}
      <div className="space-y-4 p-4">
        {error ? (
          <InlineStatus
            variant="error"
            title="Live run interrupted"
            message={error.message}
            actionLabel={error.retryable ? "Retry" : undefined}
            onAction={error.retryable ? onRetry : undefined}
          />
        ) : null}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          {isCollect ? (
            /* Collection mode: source haul drums + fresh matches */
            <div className="min-w-0 space-y-4">
              <div>
                <div className="mb-2 flex items-baseline justify-between">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                    Source haul
                  </p>
                  {sources.length > 0 ? (
                    <p className="font-mono text-[10px] text-[var(--ink-muted)]">
                      {sources.filter((s) => !s.error).length}/
                      {sources.length} reported
                    </p>
                  ) : null}
                </div>
                {sources.length > 0 ? (
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {sources.map((src, i) => (
                      <SourceDrum
                        key={src.name}
                        src={src}
                        index={i}
                        isLatest={
                          isRunning &&
                          i === sources.length - 1 &&
                          !src.error
                        }
                      />
                    ))}
                  </ul>
                ) : (
                  <div className="flex items-center gap-2.5 rounded-[8px] border border-dashed border-[var(--border-strong)] px-3.5 py-3">
                    <span className="h-1.5 w-1.5 rounded-[6px] bg-[var(--border-strong)] motion-safe:animate-pulse" />
                    <p className="text-xs text-[var(--ink-muted)]">
                      Sources are sweeping — each haul lands here as it
                      reports.
                    </p>
                  </div>
                )}
              </div>

              {results.length > 0 ? (
                <div>
                  <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                    Fresh matches
                  </p>
                  <ul className="flex flex-col gap-2">
                    {results
                      .slice(-3)
                      .reverse()
                      .map((m, i) => (
                        <MatchWireRow
                          key={
                            m.opportunity_id ??
                            `${m.title}-${m.organization}`
                          }
                          match={m}
                          highlight={isRunning && i === 0}
                        />
                      ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : (
          /* Discover mode: live match wire */
          <div className="min-w-0">
            <div className="mb-2 flex items-baseline justify-between">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                Match wire
              </p>
              {results.length > 0 ? (
                <p className="font-mono text-[10px] text-[var(--ink-muted)]">
                  {results.length} live
                </p>
              ) : null}
            </div>
            {recentMatches.length > 0 ? (
              <>
                <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto pr-0.5">
                  {recentMatches.map((m, i) => (
                    <MatchWireRow
                      key={m.opportunity_id ?? `${m.title}-${m.organization}`}
                      match={m}
                      highlight={isRunning && i === 0}
                    />
                  ))}
                </ul>
                {results.length > recentMatches.length ? (
                  <p className="mt-2 text-center font-mono text-[10px] text-[var(--ink-muted)]">
                    + {results.length - recentMatches.length} more verified —
                    they&rsquo;ll be in your matches
                  </p>
                ) : null}
              </>
            ) : (
              <div className="flex items-center gap-2.5 rounded-[8px] border border-dashed border-[var(--border-strong)] px-3.5 py-3">
                <span className="h-1.5 w-1.5 rounded-[6px] bg-[var(--border-strong)] motion-safe:animate-pulse" />
                <p className="text-xs text-[var(--ink-muted)]">
                  {isRunning
                    ? "Matches will land here as the agent verifies each posting."
                    : "No matches were produced before the run ended."}
                </p>
              </div>
            )}
          </div>
          )}

          {/* Agent log */}
          <div className="min-w-0">
            <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              Agent log
            </p>
            <AgentLog steps={steps} />
          </div>
        </div>

        {/* Source chips (discover only — collect shows the haul drums) */}
        {sources.length > 0 && !isCollect ? (
          <div className="border-t border-[var(--border)] pt-3.5">
            <div className="mb-2 flex items-baseline justify-between">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                Sources checked
              </p>
              <p className="font-mono text-[10px] text-[var(--ink-muted)]">
                {sources.length} total
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {sources.map((src, i) => (
                <span
                  key={src.name}
                  title={src.error ?? undefined}
                  style={{ animationDelay: `${i * 70}ms` }}
                  className={`live-rise inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1.5 text-[11.5px] font-medium ${
                    src.error
                      ? "border-[var(--status-missing-border)] bg-[var(--status-missing-bg)] text-[var(--status-missing-fg)]"
                      : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--ink-secondary)]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-[6px] ${
                      src.error
                        ? "bg-[var(--status-missing-fg)]"
                        : "bg-[var(--status-matched-fg)]"
                    }`}
                  />
                  <span className="capitalize">{src.name}</span>
                  <span className="font-mono text-[10px] opacity-70">
                    {src.error ? "unreachable" : `${src.fetched} found`}
                  </span>
                  {onRetrySource && src.error ? (
                    <button
                      type="button"
                      onClick={() => onRetrySource(src.name)}
                      className="ml-0.5 font-medium underline underline-offset-2"
                    >
                      Retry
                    </button>
                  ) : null}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
