import type { ReactNode } from "react";

export interface SummaryMetric {
  label: string;
  value: ReactNode;
  tone?: "default" | "matched" | "confirm" | "closing" | "missing";
  hint?: string;
}

const TONE_CLASS: Record<NonNullable<SummaryMetric["tone"]>, string> = {
  default: "text-[var(--ink)]",
  matched: "text-[var(--status-matched-fg)]",
  confirm: "text-[var(--status-confirm-fg)]",
  closing: "text-[var(--status-closing-fg)]",
  missing: "text-[var(--status-missing-fg)]",
};

/**
 * Unified 4-band page anatomy: SummaryStrip (Band 2 below PageHeader).
 * Displays 2–4 scannable metrics on a flat surface with 1px hairline dividers.
 */
export function SummaryStrip({
  items,
  label = "Page summary",
}: {
  items: SummaryMetric[];
  label?: string;
}) {
  if (items.length === 0) return null;

  const gridCols =
    items.length <= 2
      ? "grid-cols-1 min-[380px]:grid-cols-2"
      : items.length === 3
        ? "grid-cols-1 sm:grid-cols-3"
        : "grid-cols-2 sm:grid-cols-4";

  return (
    <dl
      aria-label={label}
      className={`grid ${gridCols} rounded-[12px] border border-[var(--border)] bg-[var(--surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] overflow-hidden`}
    >
      {items.map((item) => (
        <div key={item.label} className="px-4 py-3 min-w-0">
          <dt className="text-xs text-[var(--ink-muted)] truncate">
            {item.label}
          </dt>
          <dd
            className={`mt-1 tabular-mono text-lg font-semibold leading-none ${TONE_CLASS[item.tone ?? "default"]}`}
          >
            {item.value}
          </dd>
          {item.hint ? (
            <p className="mt-1 text-[11px] text-[var(--ink-muted)] truncate">
              {item.hint}
            </p>
          ) : null}
        </div>
      ))}
    </dl>
  );
}
