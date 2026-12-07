"use client";

import Link from "next/link";

export function MobileBottomBar({
  savedCount,
  onFocusMatches,
  onOpenFilters,
  onOpenAnalyze,
}: {
  savedCount: number;
  onFocusMatches: () => void;
  onOpenFilters: () => void;
  onOpenAnalyze: () => void;
}) {
  return (
    <nav
      aria-label="Mobile dashboard quick actions"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md px-2 py-1.5 grid grid-cols-4 gap-1"
    >
      <button
        type="button"
        onClick={onFocusMatches}
        className="min-h-[44px] min-w-0 truncate rounded-[6px] px-1.5 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        Matches
      </button>
      <button
        type="button"
        onClick={onOpenFilters}
        className="min-h-[44px] min-w-0 truncate rounded-[6px] px-1.5 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        Filters
      </button>
      <button
        type="button"
        onClick={onOpenAnalyze}
        className="min-h-[44px] min-w-0 truncate rounded-[6px] px-1.5 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        Analyze
      </button>
      <Link
        href="/pipeline"
        className="min-h-[44px] min-w-0 truncate inline-flex items-center justify-center rounded-[6px] px-1.5 tabular-mono text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        Pipeline ({savedCount})
      </Link>
    </nav>
  );
}
