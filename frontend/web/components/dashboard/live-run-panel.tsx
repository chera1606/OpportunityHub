"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type RefObject } from "react";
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

function sourceMonogram(name: string): string {
  const words = name.trim().split(/[\s\-_]+/).filter(Boolean);
  if (words.length === 0) return "SO";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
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
  onSelect,
}: {
  match: OpportunityMatch;
  highlight?: boolean;
  onSelect?: (match: OpportunityMatch) => void;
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
      onClick={onSelect ? () => onSelect(match) : undefined}
      className={`live-rise flex items-center gap-3 rounded-[8px] border bg-[var(--surface)] px-3 py-2.5 transition-colors ${
        onSelect ? "cursor-pointer hover:border-[var(--accent)]" : ""
      } ${
        highlight
          ? "border-[var(--status-matched-border)] shadow-[0_0_0_1px_var(--status-matched-border)]"
          : "border-[var(--border)]"
      }`}
    >
      <FitRing pct={fitPct} />
      <div className="min-w-0 flex-1">
        {onSelect ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(match);
            }}
            className="block w-full truncate text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[4px]"
          >
            {title}
          </button>
        ) : match.source_url ? (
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
      : [{ id: "connecting", label: "Connecting", status: "running" as const }];
  return (
    <div className="flex items-stretch overflow-x-auto rounded-[10px] border border-[var(--ink-panel-frame)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {segments.map((step, i) => {
        const isLive = step.status === "running";
        const isDone = step.status === "done";
        const isError = step.status === "error";
        return (
          <div
            key={`${step.id}-${i}`}
            title={step.label}
            className={`flex min-w-[112px] sm:min-w-0 flex-1 items-center justify-center gap-2 px-2.5 py-2.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.06em] transition-colors ${
              i > 0 ? "border-l border-[var(--ink-panel-frame)]" : ""
            } ${
              isError
                ? "bg-[rgba(243,161,161,.12)] text-[var(--ink-panel-danger)]"
                : isLive
                  ? "bg-[rgba(143,214,168,.12)] text-[var(--ink-panel-matched)] shadow-[inset_0_-3px_0_var(--ink-panel-matched)]"
                  : isDone
                    ? "text-[var(--ink-panel-matched)]"
                    : "text-[var(--ink-panel-muted)]"
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 shrink-0 rounded-[4px] transition-colors ${
                isError
                  ? "bg-[var(--ink-panel-danger)]"
                  : isDone || isLive
                    ? "bg-[var(--ink-panel-matched)]"
                    : "bg-white/25"
              } ${isLive ? "motion-safe:animate-pulse" : ""}`}
            />
            <span className="truncate">{truncate(step.label, 26)}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ================= search stage: radar + verify feed ================= */

const RADAR_POSITIONS: { x: number; y: number }[] = [
  { x: 16, y: 26 },
  { x: 30, y: 12 },
  { x: 50, y: 8 },
  { x: 71, y: 15 },
  { x: 88, y: 32 },
  { x: 90, y: 60 },
  { x: 71, y: 84 },
  { x: 45, y: 90 },
  { x: 22, y: 75 },
  { x: 12, y: 52 },
];

type RadarNodeState = "wait" | "run" | "hit" | "err";

interface RadarNode {
  name: string;
  state: RadarNodeState;
  count?: number | null;
}

function RadarNodeDot({ node, index }: { node: RadarNode; index: number }) {
  const pos = RADAR_POSITIONS[index % RADAR_POSITIONS.length];
  const lit = node.state === "hit";
  const errored = node.state === "err";
  const running = node.state === "run";
  return (
    <div
      className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5"
      style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
    >
      <span
        className={`relative grid h-9 w-9 place-items-center rounded-[10px] border font-mono text-[9px] font-bold transition-all duration-300 ${
          errored
            ? "border-[var(--ink-panel-danger)] text-[var(--ink-panel-danger)]"
            : lit
              ? "border-[var(--ink-panel-matched)] bg-[var(--ink-panel-matched)] text-[var(--ink-panel)] shadow-[0_0_18px_rgba(143,214,168,.5)]"
              : "border-[var(--ink-panel-frame)] bg-white/5 text-[var(--ink-panel-muted)]"
        } ${running ? "motion-safe:animate-pulse" : ""}`}
      >
        {node.count != null && node.count > 0 ? (
          <span className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-[4px] bg-[var(--ink-panel-matched)] px-0.5 font-mono text-[8px] font-bold text-[var(--ink-panel)]">
            +{node.count}
          </span>
        ) : null}
        {sourceMonogram(node.name)}
      </span>
      <span
        className={`max-w-[72px] truncate font-mono text-[8.5px] ${
          errored
            ? "text-[var(--ink-panel-danger)]"
            : lit
              ? "text-[var(--ink-panel-fg)]"
              : "text-[var(--ink-panel-muted)]"
        }`}
      >
        {node.name.split(" ")[0].slice(0, 10)}
      </span>
    </div>
  );
}

function RadarField({
  nodes,
  centerCount,
  centerLabel,
  spinning = true,
}: {
  nodes: RadarNode[];
  centerCount: number;
  centerLabel: string;
  spinning?: boolean;
}) {
  return (
    <div className="relative h-full min-h-[250px] w-full overflow-hidden rounded-[18px] border border-[var(--ink-panel-frame)] bg-[rgba(9,39,21,0.55)] shadow-[inset_0_0_40px_rgba(15,66,35,0.6)]">
      {/* Subtle radar crosshairs */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <span className="absolute left-1/2 top-0 bottom-0 w-px bg-white/[0.06]" />
        <span className="absolute top-1/2 left-0 right-0 h-px bg-white/[0.06]" />
      </div>

      {/* Centered true-circle radar rings + spinning sweep needle */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <div className="relative aspect-square h-[88%] max-w-[88%]">
          {[14, 34, 54].map((inset) => (
            <span
              key={inset}
              className="absolute rounded-full border border-white/10"
              style={{ inset: `${inset / 2}%` }}
            />
          ))}
          {spinning ? (
            <>
              <span className="lr-ping absolute inset-0 rounded-full border-[1.5px] border-[var(--ink-panel-matched)]/35" />
              <span className="lr-ping lr-ping-2 absolute inset-0 rounded-full border-[1.5px] border-[var(--ink-panel-matched)]/35" />
              <span
                className="lr-sweep absolute inset-0 rounded-full"
                style={{
                  background:
                    "conic-gradient(from 0deg, rgba(143,214,168,.46) 0deg, rgba(143,214,168,.14) 36deg, transparent 74deg, transparent)",
                }}
              >
                <span
                  className="absolute left-1/2 top-0 h-1/2 w-[2px] -translate-x-1/2 rounded-full"
                  style={{
                    background: "linear-gradient(to top, #8fd6a8, #ffffff)",
                    boxShadow: "0 0 12px 2px rgba(143, 214, 168, 0.75)",
                  }}
                />
              </span>
            </>
          ) : null}
        </div>
      </div>

      <div className="absolute left-1/2 top-1/2 z-10 flex h-[72px] w-[72px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-[18px] bg-[var(--ink-panel-matched)] text-center font-mono text-[var(--ink-panel)] shadow-[0_0_50px_rgba(143,214,168,.45)]">
        <span className="text-[20px] font-bold leading-none tabular-nums">
          {centerCount}
        </span>
        <span className="mt-1 text-[8px] font-bold uppercase tracking-[0.1em]">
          {centerLabel}
        </span>
      </div>
      {nodes.map((n, i) => (
        <RadarNodeDot key={n.name} node={n} index={i} />
      ))}
    </div>
  );
}

function matchEvidenceNote(match: OpportunityMatch): string | null {
  const blocker = match.eligibility?.blocking_reasons?.[0];
  if (blocker) return blocker;
  const prompt = match.eligibility?.confirmation_prompts?.[0];
  if (prompt) return prompt;
  if (match.reasoning) return match.reasoning;
  return null;
}

function VerifyFeedRow({
  match,
  onSelect,
}: {
  match: OpportunityMatch;
  onSelect?: (match: OpportunityMatch) => void;
}) {
  const outcome = matchOutcomeToken(match);
  const fitPct = matchFitPercent(match);
  const dim = outcome.token === "MISSING";
  const eligible = outcome.token === "MATCHED";
  const evidenceNote = matchEvidenceNote(match);
  const metaParts = [
    match.organization,
    match.source_name,
    match.days_remaining != null && match.days_remaining > 0
      ? `closes in ${match.days_remaining}d`
      : null,
  ].filter(Boolean);
  return (
    <li
      className={`live-rise rounded-[10px] border border-[var(--ink-panel-frame)] bg-[rgba(250,248,245,.07)] transition-all ${
        onSelect
          ? "hover:border-[var(--ink-panel-matched)] hover:bg-[rgba(250,248,245,.12)]"
          : ""
      } ${
        dim
          ? "opacity-50 saturate-50"
          : eligible
            ? "border-[var(--ink-panel-matched)]/40 shadow-[0_0_0_1px_var(--ink-panel-matched)]/30"
            : ""
      }`}
    >
      <button
        type="button"
        disabled={!onSelect}
        onClick={() => onSelect?.(match)}
        className={`flex w-full items-center gap-3 px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-panel-matched)] rounded-[10px] ${
          onSelect ? "cursor-pointer" : "cursor-default"
        }`}
      >
        <span
          aria-hidden="true"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border border-[var(--ink-panel-frame)] bg-white/5 font-mono text-[9px] font-bold text-[var(--ink-panel-muted)]"
        >
          {sourceMonogram(match.organization ?? match.source_name ?? "OP")}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-[var(--ink-panel-fg)]">
            {match.title}
          </p>
          <p className="truncate font-mono text-[9.5px] text-[var(--ink-panel-muted)]">
            {metaParts.join(" · ")}
            {eligible ? (
              <span className="ml-2 font-bold uppercase tracking-[0.08em] text-[var(--ink-panel-matched)]">
                · ↓ added to list
              </span>
            ) : null}
          </p>
          {evidenceNote ? (
            <p className="mt-0.5 truncate text-[11px] text-[var(--ink-panel-fg)]/80">
              {truncate(evidenceNote, 96)}
            </p>
          ) : null}
        </div>
        <FitRing pct={fitPct} size={30} />
        <StatusPill
          token={outcome.token}
          label={outcome.label}
          className="shrink-0"
        />
        {onSelect ? (
          <span
            aria-hidden="true"
            className="hidden sm:inline font-mono text-[10px] font-semibold text-[var(--ink-panel-matched)] shrink-0"
          >
            Inspect →
          </span>
        ) : null}
      </button>
    </li>
  );
}

function VerifyFeed({
  results,
  running,
  runningStep,
  onSelectMatch,
}: {
  results: OpportunityMatch[];
  running: boolean;
  runningStep?: StreamStepItem | null;
  onSelectMatch?: (match: OpportunityMatch) => void;
}) {
  const rows = [...results].reverse().slice(0, 7);
  const latest = rows[0] ?? null;
  const latestEvidence = latest ? matchEvidenceNote(latest) : null;
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-[720px] flex-1 flex-col gap-2.5">
      {running && latest ? (
        <button
          type="button"
          onClick={() => onSelectMatch?.(latest)}
          className={`w-full text-left rounded-[10px] border border-[var(--ink-panel-matched)]/35 bg-[rgba(9,39,21,0.72)] px-3.5 py-2.5 transition-colors ${
            onSelectMatch
              ? "cursor-pointer hover:border-[var(--ink-panel-matched)]"
              : "cursor-default"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[9.5px] font-bold uppercase tracking-[0.08em] text-[var(--ink-panel-matched)]">
              Agent checking · {runningStep?.label || "Verifying requirements"}
            </span>
            <span className="font-mono text-[9.5px] text-[var(--ink-panel-muted)]">
              {onSelectMatch ? "Click to inspect →" : `${results.length} checked`}
            </span>
          </div>
          <p className="mt-1 truncate text-xs font-semibold text-[var(--ink-panel-fg)]">
            {latest.title} — {latest.organization}
          </p>
          {latestEvidence ? (
            <p className="mt-0.5 truncate font-mono text-[10.5px] text-[var(--ink-panel-muted)]">
              “{truncate(latestEvidence, 100)}”
            </p>
          ) : null}
        </button>
      ) : null}

      <div className="flex items-baseline justify-between px-1">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-panel-muted)]">
          Verifying against your profile
        </p>
        <p className="font-mono text-[9.5px] tracking-[0.06em] text-[var(--ink-panel-muted)]">
          {results.length} checked · click any row to inspect ↓
        </p>
      </div>
      {rows.length > 0 ? (
        <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
          {rows.map((m) => (
            <VerifyFeedRow
              key={m.opportunity_id ?? `${m.title}-${m.organization}`}
              match={m}
              onSelect={onSelectMatch}
            />
          ))}
        </ul>
      ) : (
        <div className="flex flex-1 items-center justify-center rounded-[12px] border border-dashed border-[var(--ink-panel-frame)]">
          <p className="px-4 text-center font-mono text-[11px] text-[var(--ink-panel-muted)]">
            {running
              ? "Matches land here the moment each posting passes verification."
              : "No postings were verified before the run ended."}
          </p>
        </div>
      )}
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
  onSelectMatch,
  onJumpToList,
  listTargetRef,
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
  onSelectMatch?: (match: OpportunityMatch) => void;
  onJumpToList?: () => void;
  listTargetRef?: RefObject<HTMLDivElement | null>;
  onDismiss: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const verifyAreaRef = useRef<HTMLDivElement>(null);
  const flownKeysRef = useRef<Set<string>>(new Set());

  const runActive = status === "connecting" || status === "streaming";

  useEffect(() => {
    if (!runActive) return;
    flownKeysRef.current.clear();
    const resetId = window.setTimeout(() => setElapsedSec(0), 0);
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => {
      window.clearTimeout(resetId);
      window.clearInterval(id);
    };
  }, [runActive]);

  // Throw newly verified matches down into the Discover list below
  useEffect(() => {
    if (!runActive || !open) return;
    if (
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.getAttribute("data-low-data") === "true"
    ) {
      return;
    }
    const fromEl = verifyAreaRef.current;
    const toEl = listTargetRef?.current;
    if (!fromEl || !toEl) return;

    const newlyVerified = results.filter((m) => {
      const outcome = matchOutcomeToken(m);
      if (outcome.token !== "MATCHED" && outcome.token !== "NEEDS_CONFIRMATION") {
        return false;
      }
      const key = m.opportunity_id ?? `${m.title}-${m.organization}`;
      if (flownKeysRef.current.has(key)) return false;
      flownKeysRef.current.add(key);
      return true;
    });
    if (newlyVerified.length === 0) return;

    const latest = newlyVerified[newlyVerified.length - 1];
    const srcRect = fromEl.getBoundingClientRect();
    const dstRect = toEl.getBoundingClientRect();
    const startX = srcRect.left + srcRect.width * 0.5 - 115;
    const startY = srcRect.top + Math.min(120, srcRect.height * 0.35);
    const endX = dstRect.left + Math.min(140, dstRect.width * 0.2);
    const endY = Math.min(window.innerHeight - 60, Math.max(startY + 120, dstRect.top + 36));

    const flyer = document.createElement("div");
    flyer.setAttribute("aria-hidden", "true");
    flyer.className =
      "pointer-events-none fixed z-50 w-[230px] rounded-[11px] border border-[var(--status-matched-border)] bg-[var(--surface)] px-3 py-2.5 text-[var(--ink)] shadow-[0_18px_44px_-14px_rgba(0,0,0,0.35)]";
    flyer.style.left = `${startX}px`;
    flyer.style.top = `${startY}px`;

    const titleEl = document.createElement("b");
    titleEl.className = "block truncate text-[11.5px] font-semibold";
    titleEl.textContent = latest.title;

    const metaEl = document.createElement("span");
    metaEl.className =
      "mt-0.5 block truncate font-mono text-[9.5px] text-[var(--status-matched-fg)]";
    const pct = matchFitPercent(latest);
    metaEl.textContent = `${latest.organization}${pct !== null ? ` · ${pct}% fit` : ""} ↓`;

    flyer.appendChild(titleEl);
    flyer.appendChild(metaEl);
    document.body.appendChild(flyer);

    const anim = flyer.animate(
      [
        { transform: "translate(0, 0) scale(1)", opacity: 0.96 },
        {
          transform: `translate(${endX - startX}px, ${endY - startY}px) scale(0.92)`,
          opacity: 0.15,
        },
      ],
      { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
    );
    const cleanup = () => flyer.remove();
    anim.onfinish = cleanup;
    anim.oncancel = cleanup;
    return () => {
      anim.cancel();
      flyer.remove();
    };
  }, [results, runActive, open, listTargetRef]);

  const isCollect = mode === "collect";
  const foundCount =
    sources.length > 0
      ? sources.reduce((sum, s) => sum + s.fetched, 0)
      : progress?.total ?? results.length;
  const animatedFoundCount = useAnimatedNumber(foundCount, 500);

  if (status === "idle" || !open) {
    return null;
  }

  const isRunning = runActive;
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

  const topMatches = [...results]
    .sort((a, b) => (b.relevance_score ?? 0) - (a.relevance_score ?? 0))
    .slice(0, 3);

  const indexedCount =
    typeof summaryMeta?.indexed_count === "number"
      ? summaryMeta.indexed_count
      : null;

  // ---- shared console chrome ----
  const consoleShell = (children: React.ReactNode) => (
    <div
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden text-[var(--ink-panel-fg)]"
      style={{
        background:
          "radial-gradient(1100px 480px at 12% -10%, rgba(143,214,168,0.13), transparent 60%), radial-gradient(900px 420px at 88% 112%, rgba(240,198,116,0.10), transparent 60%), linear-gradient(160deg,#13502f 0%,#0f4223 55%,#0a331b 100%)",
      }}
    >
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
      <div className="relative flex h-full min-h-0 flex-col">{children}</div>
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
                {typeof summaryMeta?.summary === "string" &&
                summaryMeta.summary.trim()
                  ? summaryMeta.summary
                  : "No matching postings found with your current keywords and sources."}
              </p>
              {Array.isArray(summaryMeta?.source_errors) &&
              summaryMeta.source_errors.length > 0 ? (
                <p className="font-mono text-[11px] text-[var(--status-missing-fg)]">
                  Source errors: {(summaryMeta.source_errors as string[]).slice(0, 3).join(" · ")}
                </p>
              ) : null}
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
                    onSelect={onSelectMatch}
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

  /* ---- search stage phase detection ---- */
  const searchStep = steps.find((s) => s.id === "search");
  const searchDone = searchStep?.status === "done";
  const searchRunning = searchStep?.status === "running";
  const stageHint = `${runningStep?.label ?? ""} ${progress?.stage ?? ""}`;
  const evaluating =
    progress !== null ||
    results.length > 0 ||
    runningStep?.id === "evaluate" ||
    /eligib|rank|check/i.test(stageHint);
  const verifying = isRunning && evaluating;

  const reportedByName = new Map(
    sources.map((s) => [s.name.toLowerCase(), s])
  );
  const nodeNames = isCollect
    ? [
        ...expectedSources,
        ...sources
          .map((s) => s.name)
          .filter(
            (n) =>
              !expectedSources.some(
                (e) => e.toLowerCase() === n.toLowerCase()
              )
          ),
      ]
    : expectedSources.length > 0
      ? expectedSources
      : steps.map((s) => s.label);
  const radarNodes: RadarNode[] = nodeNames.slice(0, 10).map((name) => {
    const rep = reportedByName.get(name.toLowerCase());
    if (isCollect) {
      return {
        name,
        state: rep
          ? rep.error
            ? ("err" as const)
            : ("hit" as const)
          : searchDone
            ? ("wait" as const)
            : ("run" as const),
        count: rep && !rep.error ? rep.fetched : null,
      };
    }
    return {
      name,
      state: rep
        ? rep.error
          ? ("err" as const)
          : ("hit" as const)
        : searchDone
          ? ("hit" as const)
          : searchRunning
            ? ("run" as const)
            : ("wait" as const),
      count: null,
    };
  });
  const railPct =
    progress && progress.total > 0
      ? Math.round((progress.done / progress.total) * 100)
      : null;

  const statusDotClass = isRunning
    ? "bg-[var(--ink-panel-fg)]"
    : status === "stopped"
      ? "bg-[var(--ink-panel-confirm)]"
      : "bg-[var(--ink-panel-danger)]";

  return (
    <section
      aria-label="Live agent run"
      aria-busy={isRunning}
      className="flex min-h-[430px] flex-col overflow-y-auto rounded-[12px] border border-[var(--border)] bg-[var(--surface)] lg:h-[calc(100dvh-180px)] lg:overflow-hidden"
    >
      {error ? (
        <div className="p-4 pb-0">
          <InlineStatus
            variant="error"
            title="Live run interrupted"
            message={error.message}
            actionLabel={error.retryable ? "Retry" : undefined}
            onAction={error.retryable ? onRetry : undefined}
          />
        </div>
      ) : null}
      {consoleShell(
        <div className="flex h-full min-h-0 flex-col px-5 pb-4 pt-4">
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
              <div className="min-w-0">
                <h2 className="truncate font-serif-display text-[17px] italic leading-tight text-[var(--ink-panel-fg)]">
                  {stageTitle}
                  {isRunning ? (
                    <span
                      aria-hidden="true"
                      className="live-caret ml-1 inline-block h-[0.8em] w-[2px] translate-y-[0.06em] bg-[var(--ink-panel-matched)]"
                    />
                  ) : null}
                </h2>
                <p className="truncate font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--ink-panel-muted)]">
                  {mode === "collect" ? "Agent run · refresh" : "Agent run · discover"}
                  {" · "}
                  {stageSub}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {railPct !== null && isRunning ? (
                <span className="rounded-[8px] border border-[var(--ink-panel-frame)] bg-white/5 px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums text-[var(--ink-panel-matched)]">
                  {railPct}%
                </span>
              ) : null}
              {isRunning ? (
                <>
                  {results.length > 0 && onJumpToList ? (
                    <ConsoleButton onClick={onJumpToList}>
                      View list ({results.length}) ↓
                    </ConsoleButton>
                  ) : null}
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

          {/* journey segments */}
          <div className="mt-3">
            <JourneySegments steps={steps} />
          </div>

          {/* unified stage: spinning radar left + live agent verification feed right */}
          {isRunning || results.length > 0 ? (
            <div className="mt-3 grid min-h-0 flex-1 gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
              <div className="flex min-h-[250px] flex-col gap-2">
                <RadarField
                  nodes={radarNodes}
                  centerCount={verifying ? matchedCount : animatedFoundCount}
                  centerLabel={verifying ? "MATCHED" : isCollect ? "PULLED" : "FOUND"}
                  spinning={isRunning}
                />
                {radarNodes.some((n) => n.state === "err") && onRetrySource ? (
                  <div className="flex flex-wrap items-center gap-1.5 px-1">
                    {radarNodes
                      .filter((n) => n.state === "err")
                      .map((n) => (
                        <button
                          key={n.name}
                          type="button"
                          onClick={() => onRetrySource(n.name)}
                          className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--ink-panel-danger)]/50 px-2 py-0.5 font-mono text-[9.5px] text-[var(--ink-panel-danger)] hover:bg-white/10"
                        >
                          <span>{n.name.split(" ")[0]}</span>
                          <span className="underline">retry</span>
                        </button>
                      ))}
                  </div>
                ) : null}
              </div>

              <div ref={verifyAreaRef} className="flex min-h-0 flex-col">
                <VerifyFeed
                  results={results}
                  running={isRunning}
                  runningStep={runningStep}
                  onSelectMatch={onSelectMatch}
                />
              </div>
            </div>
          ) : steps.length > 0 ? (
            <div className="mt-3 flex-1 overflow-y-auto rounded-[10px] border border-[var(--ink-panel-frame)] bg-[var(--surface)] p-4">
              <AgentLog steps={steps} />
            </div>
          ) : null}

          {/* narration ticker */}
          <div className="mt-3 flex min-h-[22px] items-center gap-2.5 border-t border-[var(--ink-panel-frame)] pt-3">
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
          <div className="mt-3 flex flex-wrap gap-x-7 gap-y-1.5 pb-1 font-mono text-[11px] text-[var(--ink-panel-muted)]">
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

    </section>
  );
}
