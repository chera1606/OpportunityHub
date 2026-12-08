"use client";

import { useState } from "react";
import type { StreamStepItem, StreamToolItem } from "@/hooks/use-event-stream";

function StepIcon({ status }: { status: StreamStepItem["status"] }) {
  if (status === "running") {
    return (
      <span
        aria-label="Running"
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--accent)]"
      >
        <span className="h-1.5 w-1.5 rounded-[4px] bg-[var(--accent)] motion-safe:animate-pulse" />
      </span>
    );
  }
  if (status === "error") {
    return (
      <span
        aria-label="Error"
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border border-[var(--status-missing-border)] bg-[var(--status-missing-bg)] text-[10px] font-bold text-[var(--status-missing-fg)]"
      >
        !
      </span>
    );
  }
  return (
    <span
      aria-label="Done"
      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] text-[10px] font-bold text-[var(--status-matched-fg)]"
    >
      ✓
    </span>
  );
}

function formatTotalDuration(steps: StreamStepItem[]): string | null {
  const totalMs = steps.reduce((acc, s) => acc + (s.durationMs ?? 0), 0);
  if (totalMs <= 0) return null;
  if (totalMs < 1000) return `${totalMs}ms`;
  return `${(totalMs / 1000).toFixed(1)}s`;
}

export function LiveSteps({
  steps,
  tools = [],
  rawDetails,
  isRunning = false,
  hasAnswerStarted = false,
  variant = "disclosure",
}: {
  steps: StreamStepItem[];
  tools?: StreamToolItem[];
  rawDetails?: unknown;
  isRunning?: boolean;
  hasAnswerStarted?: boolean;
  variant?: "disclosure" | "timeline";
}) {
  // User override toggles expansion explicitly; default auto-collapses once answer begins
  const [userExpanded, setUserExpanded] = useState<boolean | null>(null);
  const [showRaw, setShowRaw] = useState(false);

  if (steps.length === 0 && tools.length === 0) {
    return null;
  }

  const autoOpen = variant === "timeline" || (isRunning && !hasAnswerStarted);
  const isOpen = userExpanded ?? autoOpen;

  const toolCount = tools.length;
  const durationLabel = formatTotalDuration(steps);
  const runningStep = steps.find((s) => s.status === "running");
  const summaryLabel = runningStep
    ? `${runningStep.label}...`
    : toolCount > 0
      ? `Used ${toolCount} ${toolCount === 1 ? "tool" : "tools"}${durationLabel ? ` in ${durationLabel}` : ""}`
      : `Completed ${steps.length} ${steps.length === 1 ? "step" : "steps"}${durationLabel ? ` in ${durationLabel}` : ""}`;

  if (variant === "timeline") {
    return (
      <ol className="space-y-2.5" aria-label="Agent progress steps">
        {steps.map((step) => (
          <li key={step.id} className="flex items-start gap-2.5 text-xs">
            <div className="pt-0.5">
              <StepIcon status={step.status} />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={
                    step.status === "running"
                      ? "font-semibold text-[var(--ink)]"
                      : step.status === "error"
                        ? "font-medium text-[var(--status-missing-fg)]"
                        : "font-medium text-[var(--ink)]"
                  }
                >
                  {step.label}
                </span>
                {typeof step.durationMs === "number" ? (
                  <span className="tabular-mono text-[11px] text-[var(--ink-muted)]">
                    {step.durationMs < 1000
                      ? `${step.durationMs}ms`
                      : `${(step.durationMs / 1000).toFixed(1)}s`}
                  </span>
                ) : null}
              </div>
              {step.detail ? (
                <p className="text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                  {step.detail}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setUserExpanded(!isOpen)}
        className="min-h-[44px] sm:min-h-[32px] inline-flex items-center gap-2 rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--border-strong)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        <span aria-hidden="true" className="text-[10px]">
          {isOpen ? "▾" : "▸"}
        </span>
        {isRunning ? (
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-[4px] bg-[var(--accent)] motion-safe:animate-pulse"
          />
        ) : null}
        <span>{summaryLabel}</span>
      </button>

      {isOpen ? (
        <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]/70 p-3 text-xs space-y-2.5">
          <ol className="space-y-2">
            {steps.map((step) => (
              <li key={step.id} className="flex items-start gap-2">
                <div className="pt-0.5">
                  <StepIcon status={step.status} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-[var(--ink)]">
                      {step.label}
                    </span>
                    {typeof step.durationMs === "number" ? (
                      <span className="tabular-mono text-[11px] text-[var(--ink-muted)]">
                        {step.durationMs < 1000
                          ? `${step.durationMs}ms`
                          : `${(step.durationMs / 1000).toFixed(1)}s`}
                      </span>
                    ) : null}
                  </div>
                  {step.detail ? (
                    <p className="text-[11px] text-[var(--ink-secondary)]">
                      {step.detail}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>

          {rawDetails !== undefined ? (
            <div className="border-t border-[var(--border)] pt-2">
              <button
                type="button"
                onClick={() => setShowRaw((prev) => !prev)}
                className="text-[11px] font-medium text-[var(--accent)] hover:underline"
              >
                {showRaw ? "Hide details" : "Details (raw tool log)"}
              </button>

              {showRaw ? (
                <pre className="mt-2 overflow-x-auto rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-2.5 tabular-mono text-[11px] text-[var(--ink-secondary)]">
                  {JSON.stringify(rawDetails, null, 2)}
                </pre>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
