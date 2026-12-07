"use client";

import type { PipelineKpiFilter } from "@/components/pipeline/pipeline-helpers";

export function PipelineKpiStrip({
  activeFilter,
  onSelectFilter,
  totalCount,
  closingSoonCount,
  readyCount,
  submittedCount,
  waitingCount,
}: {
  activeFilter: PipelineKpiFilter;
  onSelectFilter: (next: PipelineKpiFilter) => void;
  totalCount: number;
  closingSoonCount: number;
  readyCount: number;
  submittedCount: number;
  waitingCount: number;
}) {
  const pills: Array<{
    key: PipelineKpiFilter;
    label: string;
    value: number;
    dotClass?: string;
  }> = [
    { key: "all", label: "All", value: totalCount },
    {
      key: "closing_soon",
      label: "Closing <= 7d",
      value: closingSoonCount,
      dotClass: "bg-[var(--status-closing-fg)]",
    },
    {
      key: "ready",
      label: "Ready",
      value: readyCount,
      dotClass: "bg-[var(--status-confirm-fg)]",
    },
    {
      key: "submitted",
      label: "Submitted",
      value: submittedCount,
      dotClass: "bg-[var(--status-matched-fg)]",
    },
    {
      key: "waiting",
      label: "Waiting reply",
      value: waitingCount,
      dotClass: "bg-[var(--ink-secondary)]",
    },
  ];

  return (
    <div
      aria-label="Pipeline filter pills"
      className="flex flex-wrap items-center gap-1.5"
    >
      {pills.map((pill) => {
        const isActive = activeFilter === pill.key;
        return (
          <button
            key={pill.key}
            type="button"
            aria-pressed={isActive}
            onClick={() =>
              onSelectFilter(
                pill.key === "all"
                  ? "all"
                  : isActive
                    ? "all"
                    : pill.key
              )
            }
            className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              isActive
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)] font-semibold"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] font-medium"
            }`}
          >
            {pill.dotClass ? (
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-[4px] ${pill.dotClass}`}
              />
            ) : null}
            <span>{pill.label}</span>
            <span className="tabular-mono text-[11px] text-[var(--ink)]">
              {pill.value}
            </span>
          </button>
        );
      })}
    </div>
  );
}
