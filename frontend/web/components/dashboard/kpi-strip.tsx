"use client";

import type { KpiFilterKey } from "@/components/dashboard/types";

export function KpiStrip({
  activeKpi,
  onSelectKpi,
  totalVisibleCount,
  eligibleCount,
  confirmCount,
  closingSoonCount,
}: {
  activeKpi: KpiFilterKey;
  onSelectKpi: (next: KpiFilterKey) => void;
  totalVisibleCount?: number | null;
  eligibleCount: number | null;
  confirmCount: number | null;
  closingSoonCount: number | null;
  indexedCount?: number | null;
  activeSourcesCount?: number;
  onBrowseIndexed?: () => void;
  loadingIndex?: boolean;
}) {
  const pills: Array<{
    key: KpiFilterKey;
    label: string;
    value: number | null;
    dotClass?: string;
  }> = [
    {
      key: "ALL",
      label: "All relevant",
      value: totalVisibleCount ?? null,
    },
    {
      key: "ELIGIBLE",
      label: "Eligible",
      value: eligibleCount,
      dotClass: "bg-[var(--status-matched-fg)]",
    },
    {
      key: "NEEDS_CONFIRMATION",
      label: "Review",
      value: confirmCount,
      dotClass: "bg-[var(--status-confirm-fg)]",
    },
    {
      key: "CLOSING_SOON",
      label: "Closing <= 7d",
      value: closingSoonCount,
      dotClass: "bg-[var(--status-closing-fg)]",
    },
  ];

  return (
    <div
      aria-label="Opportunity summary counters"
      className="flex flex-wrap items-center gap-1.5"
    >
      {pills.map((pill) => {
        const isActive =
          pill.key === "ALL" ? activeKpi === "ALL" : activeKpi === pill.key;
        return (
          <button
            key={pill.key}
            type="button"
            aria-pressed={isActive}
            onClick={() =>
              onSelectKpi(
                pill.key === "ALL"
                  ? "ALL"
                  : activeKpi === pill.key
                    ? "ALL"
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
            <span className="tabular-mono rounded-[4px] bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ink)]">
              {pill.value !== null ? pill.value : "—"}
            </span>
          </button>
        );
      })}
    </div>
  );
}
