"use client";

import type { CollectionReport } from "@/lib/types/ai";
import { Badge } from "@/components/ui/badge";

export function CollectionSummaryBanner({
  report,
  onDismiss,
}: {
  report: CollectionReport;
  onDismiss: () => void;
}) {
  return (
    <section
      aria-label="Live collection summary"
      className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-[var(--ink)]">
            Live sync complete
          </span>
          <Badge mono tone="accent">
            +{report.indexed_count} indexed
          </Badge>
          <Badge mono>{report.fetched_count} fetched</Badge>
          {report.skipped_existing > 0 ? (
            <Badge mono>{report.skipped_existing} unchanged</Badge>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
        >
          Dismiss
        </button>
      </div>

      {report.source_errors.length > 0 ? (
        <p className="rounded-[6px] border border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)] px-3 py-2 text-[var(--status-confirm-fg)]">
          Some sources were unreachable ({report.source_errors.length}). Try
          again later or paste a single post directly in Analyze.
        </p>
      ) : null}
    </section>
  );
}
