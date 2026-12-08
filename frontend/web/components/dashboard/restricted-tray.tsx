"use client";

import { useState } from "react";
import type { DashboardOpportunityItem } from "@/components/dashboard/types";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";

export function RestrictedTray({
  items,
  overridingId,
  onShowAnyway,
  onInspect,
}: {
  items: DashboardOpportunityItem[];
  overridingId: string | null;
  onShowAnyway: (item: DashboardOpportunityItem) => void;
  onInspect: (item: DashboardOpportunityItem) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  if (items.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Hidden restricted opportunities"
      className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2 min-w-0">
          <StatusPill token="MISSING" label="Filtered" />
          <span className="text-xs font-medium text-[var(--ink)] wrap-anywhere">
            Hidden: region or seniority mismatch (
            <span className="tabular-mono">{items.length}</span>)
          </span>
        </div>

        <Button
          variant="ghost"
          size="sm"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="min-h-[44px] lg:min-h-[36px]"
        >
          {expanded ? "Hide list" : "Review hidden"}
        </Button>
      </div>

      {expanded ? (
        <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
          {items.map((item) => {
            const blocker =
              item.eligibility?.tier1_checks.find((c) => c.status === "MISSING") ??
              item.eligibility?.tier2_checks.find((c) => c.status === "MISSING");
            const quote = blocker?.supporting_quote;
            const reason =
              blocker?.reason ??
              item.eligibility?.blocking_reasons[0] ??
              item.reasoning;

            return (
              <div key={item.id} className="p-4 space-y-2 text-xs min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h4 className="font-semibold text-[var(--ink)] wrap-anywhere">
                      {item.title}
                    </h4>
                    <p className="text-[var(--ink-secondary)] truncate">
                      {item.organization} · {item.location}
                    </p>
                  </div>
                  <StatusPill token="MISSING" label="Not eligible" />
                </div>

                <p className="text-[var(--ink-secondary)] wrap-anywhere text-pretty">{reason}</p>

                {quote ? (
                  <blockquote className="rounded-[6px] border-l-2 border-[var(--border-strong)] bg-[var(--surface-muted)] px-3 py-2 text-[11px] italic text-[var(--ink-secondary)] wrap-anywhere">
                    &ldquo;{quote}&rdquo;
                  </blockquote>
                ) : null}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onInspect(item)}
                    className="min-h-[44px] lg:min-h-[36px]"
                  >
                    Inspect evidence
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={overridingId === item.id}
                    onClick={() => onShowAnyway(item)}
                    className="min-h-[44px] lg:min-h-[36px]"
                  >
                    {overridingId === item.id ? "Updating..." : "Show anyway"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
