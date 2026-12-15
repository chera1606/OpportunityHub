"use client";

import { useState } from "react";
import type { DashboardOpportunityItem } from "@/components/dashboard/types";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { StatusPill } from "@/components/ui/status-pill";

function blockerInfo(item: DashboardOpportunityItem): {
  reason: string;
  quote: string | null;
} {
  const blocker =
    item.eligibility?.tier1_checks.find((c) => c.status === "MISSING") ??
    item.eligibility?.tier2_checks.find((c) => c.status === "MISSING");
  return {
    reason:
      blocker?.reason ??
      item.eligibility?.blocking_reasons[0] ??
      item.reasoning ??
      "It did not meet the eligibility checks for your profile.",
    quote: blocker?.supporting_quote ?? null,
  };
}

export function RestrictedTray({
  items,
  overridingId,
  defaultExpanded = false,
  onShowAnyway,
  onInspect,
}: {
  items: DashboardOpportunityItem[];
  overridingId: string | null;
  defaultExpanded?: boolean;
  onShowAnyway: (
    item: DashboardOpportunityItem
  ) => void | Promise<void | boolean>;
  onInspect: (item: DashboardOpportunityItem) => void;
}) {
  const [userExpanded, setUserExpanded] = useState<boolean | null>(null);
  const expanded = userExpanded ?? defaultExpanded;
  const [confirmItem, setConfirmItem] =
    useState<DashboardOpportunityItem | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  async function confirmShowAnyway() {
    if (!confirmItem || confirmBusy) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      const result = await onShowAnyway(confirmItem);
      if (result === false) {
        setConfirmError(
          "Could not update hidden status. Check your connection and try again."
        );
      } else {
        setConfirmItem(null);
      }
    } catch {
      setConfirmError(
        "Could not update hidden status. Check your connection and try again."
      );
    } finally {
      setConfirmBusy(false);
    }
  }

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
          onClick={() => setUserExpanded(!expanded)}
          className="min-h-[44px] lg:min-h-[36px]"
        >
          {expanded ? "Hide list" : "Review hidden"}
        </Button>
      </div>

      {expanded ? (
        <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
          {items.map((item) => {
            const { reason, quote } = blockerInfo(item);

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
                    onClick={() => {
                      setConfirmItem(item);
                      setConfirmError(null);
                    }}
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

      <ConfirmDialog
        open={confirmItem !== null}
        title="Show a hidden opportunity?"
        description={
          confirmItem
            ? `Hidden because: ${blockerInfo(confirmItem).reason} Showing it anyway only adds it back to your match list — the eligibility result and its evidence stay exactly the same.${confirmError ? ` ${confirmError}` : ""}`
            : ""
        }
        confirmLabel="Show anyway"
        cancelLabel="Keep hidden"
        destructive={false}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) {
            setConfirmItem(null);
            setConfirmError(null);
          }
        }}
        onConfirm={() => void confirmShowAnyway()}
      />
    </section>
  );
}
