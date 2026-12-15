"use client";

import type { KpiFilterKey, SortKey } from "@/components/dashboard/types";

export function KpiStrip({
  activeKpi,
  onSelectKpi,
  hasItems = false,
  eligibilityComputed = false,
  onCheckEligibility,
  checkingEligibility = false,
  totalVisibleCount,
  eligibleCount,
  confirmCount,
  closingSoonCount,
  newCount,
  sort = "fit",
  onSortChange,
}: {
  activeKpi: KpiFilterKey;
  onSelectKpi: (next: KpiFilterKey) => void;
  hasItems?: boolean;
  eligibilityComputed?: boolean;
  onCheckEligibility?: () => void;
  checkingEligibility?: boolean;
  totalVisibleCount?: number | null;
  eligibleCount: number | null;
  confirmCount: number | null;
  closingSoonCount: number | null;
  newCount?: number | null;
  sort?: SortKey;
  onSortChange?: (next: SortKey) => void;
  indexedCount?: number | null;
  activeSourcesCount?: number;
  onBrowseIndexed?: () => void;
  loadingIndex?: boolean;
}) {
  const chips: Array<{
    key: KpiFilterKey;
    label: string;
    count: number | null;
  }> = [
    {
      key: "ALL",
      label: "All",
      count: totalVisibleCount ?? null,
    },
    {
      key: "ELIGIBLE",
      label: "Eligible",
      count: eligibleCount,
    },
    {
      key: "NEEDS_CONFIRMATION",
      label: "Needs confirmation",
      count: confirmCount,
    },
    {
      key: "CLOSING_SOON",
      label: "Closing soon",
      count: closingSoonCount,
    },
    {
      key: "NEW",
      label: "New",
      count: newCount ?? null,
    },
  ];

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
      {hasItems && !eligibilityComputed ? (
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="text-[var(--ink-muted)]">
            Eligibility: Not checked yet
          </span>
          {onCheckEligibility ? (
            <button
              type="button"
              onClick={onCheckEligibility}
              disabled={checkingEligibility}
              className="min-h-[36px] sm:min-h-[32px] font-semibold text-[var(--accent)] hover:underline disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px]"
            >
              {checkingEligibility ? "Checking..." : "Check eligibility"}
            </button>
          ) : null}
        </div>
      ) : (
        <div className="relative min-w-0 flex-1">
          <div
            role="group"
            aria-label="Eligibility and deadline filters"
            className="flex items-center gap-2 overflow-x-auto snap-x snap-mandatory pr-6 sm:pr-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {chips.map((chip) => {
              const isActive =
                chip.key === "ALL"
                  ? activeKpi === "ALL"
                  : activeKpi === chip.key;
              const showCount =
                typeof chip.count === "number" && chip.count > 0;

              return (
                <button
                  key={chip.key}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() =>
                    onSelectKpi(
                      chip.key === "ALL"
                        ? "ALL"
                        : activeKpi === chip.key
                          ? "ALL"
                          : chip.key
                    )
                  }
                  className={`snap-start shrink-0 min-h-[36px] sm:min-h-[32px] inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    isActive
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
                  }`}
                >
                  <span>{chip.label}</span>
                  {showCount ? (
                    <span className="tabular-mono text-[11px] font-semibold opacity-85">
                      {chip.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          {/* Mobile right scroll-edge fade */}
          <div
            aria-hidden="true"
            className="pointer-events-none sm:hidden absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[var(--surface)] to-transparent"
          />
        </div>
      )}

      {onSortChange ? (
        <div className="flex items-center justify-end shrink-0">
          <select
            aria-label="Sort opportunities"
            value={sort}
            onChange={(e) => onSortChange(e.target.value as SortKey)}
            className="min-h-[36px] sm:min-h-[32px] rounded-[6px] border border-transparent bg-transparent px-2 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <option value="fit">Sort: Best fit</option>
            <option value="deadline">Sort: Closing soon</option>
            <option value="newest">Sort: Newest</option>
          </select>
        </div>
      ) : null}
    </div>
  );
}
