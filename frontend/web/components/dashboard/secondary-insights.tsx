"use client";

import Link from "next/link";
import type { DashboardSecondaryData } from "@/components/dashboard/types";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Drawer } from "@/components/ui/drawer";
import { StatusPill } from "@/components/ui/status-pill";

export function ReturningSummaryBanner({
  eligibleCount,
  closingSoonCount,
  savedCount,
  onFilterClosingSoon,
}: {
  eligibleCount: number;
  closingSoonCount: number;
  savedCount: number;
  onFilterClosingSoon: () => void;
}) {
  return (
    <section
      aria-label="What changed since last visit"
      className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
    >
      <p className="text-[var(--ink)]">
        <span className="font-semibold">Summary:</span>{" "}
        <span className="tabular-mono font-medium">{eligibleCount}</span>{" "}
        {eligibleCount === 1 ? "match" : "matches"} ready,{" "}
        <span className="tabular-mono font-medium">{closingSoonCount}</span>{" "}
        closing within 7 days,{" "}
        <span className="tabular-mono font-medium">{savedCount}</span> saved.
      </p>
      {closingSoonCount > 0 ? (
        <button
          type="button"
          onClick={onFilterClosingSoon}
          className="text-xs font-semibold text-[var(--accent)] underline underline-offset-2"
        >
          View closing within 7 days →
        </button>
      ) : null}
    </section>
  );
}

export function SecondaryInsights({ data }: { data: DashboardSecondaryData }) {
  const maxSkillGapCount = Math.max(
    1,
    ...data.topSkillGaps.map((g) => g.missingCount)
  );
  const totalPipeline = Math.max(
    1,
    data.pipelineSnapshot.discovered +
      data.pipelineSnapshot.ready +
      data.pipelineSnapshot.submitted
  );
  const hasPipelineItems =
    data.pipelineSnapshot.discovered +
      data.pipelineSnapshot.ready +
      data.pipelineSnapshot.submitted >
    0;

  return (
    <section
      aria-label="Prep snapshot"
      className="grid gap-4 lg:grid-cols-3"
    >
      <Card className="p-4 lg:p-5 space-y-3 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Saved deadlines
          </h2>
          <Link
            href="/pipeline?view=deadlines"
            className="text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
          >
            Timeline →
          </Link>
        </div>
        <div className="divide-y divide-[var(--border)]">
          {data.upcomingDeadlines.length === 0 ? (
            <p className="py-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
              No saved deadlines within 30 days. Save roles above to track submission dates.
            </p>
          ) : (
            data.upcomingDeadlines.map((dl) => (
              <Link
                key={dl.id}
                href={`/pipeline?open=${dl.id}`}
                className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs group hover:text-[var(--accent)] transition-colors"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[var(--ink)] group-hover:text-[var(--accent)] truncate">
                    {dl.title}
                  </p>
                  <p className="text-[11px] text-[var(--ink-secondary)] truncate">
                    {dl.organization}
                  </p>
                </div>
                <StatusPill
                  token={dl.daysRemaining <= 7 ? "CLOSING_SOON" : dl.outcomeToken}
                  mono
                  label={`${dl.daysRemaining}d`}
                />
              </Link>
            ))
          )}
        </div>
      </Card>

      <Card className="p-4 lg:p-5 space-y-3 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Skills requested often
          </h2>
          <Link
            href="/profile"
            className="text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
          >
            Update profile →
          </Link>
        </div>
        {data.topSkillGaps.length === 0 ? (
          <p className="py-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
            Run <strong className="text-[var(--ink)]">Find my matches</strong> to
            reveal recurring missing skills across live postings.
          </p>
        ) : (
          <div className="space-y-2.5">
            {data.topSkillGaps.map((gap) => {
              const barPct = Math.round(
                (gap.missingCount / maxSkillGapCount) * 100
              );
              return (
                <div
                  key={gap.skill}
                  className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-2 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--ink)] truncate">
                        {gap.skill}
                      </p>
                      <p className="text-[11px] text-[var(--ink-secondary)] truncate">
                        {gap.targetRoles}
                      </p>
                    </div>
                    <Badge mono tone="dashed">
                      {gap.missingCount}{" "}
                      {gap.missingCount === 1 ? "role" : "roles"}
                    </Badge>
                  </div>
                  <div
                    className="h-1 w-full overflow-hidden rounded-[6px] bg-[var(--surface-subtle)]"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full bg-[var(--accent)]"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card className="p-4 lg:p-5 space-y-3 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Launchpad pulse
          </h2>
          <Link
            href="/pipeline"
            className="text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
          >
            Open Launchpad →
          </Link>
        </div>

        {/* Mini Proportional Funnel Track */}
        <div
          className="flex h-2 w-full overflow-hidden rounded-[6px] bg-[var(--surface-muted)]"
          aria-hidden="true"
        >
          {hasPipelineItems ? (
            <>
              <div
                className="h-full bg-[var(--border-strong)]"
                style={{
                  width: `${(data.pipelineSnapshot.discovered / totalPipeline) * 100}%`,
                }}
              />
              <div
                className="h-full bg-[var(--status-confirm-fg)]"
                style={{
                  width: `${(data.pipelineSnapshot.ready / totalPipeline) * 100}%`,
                }}
              />
              <div
                className="h-full bg-[var(--accent)]"
                style={{
                  width: `${(data.pipelineSnapshot.submitted / totalPipeline) * 100}%`,
                }}
              />
            </>
          ) : null}
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]/60 p-2.5">
            <p className="tabular-mono text-lg font-semibold text-[var(--ink)]">
              {data.pipelineSnapshot.discovered}
            </p>
            <p className="text-[11px] text-[var(--ink-secondary)]">
              Discovered
            </p>
          </div>
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]/60 p-2.5">
            <p className="tabular-mono text-lg font-semibold text-[var(--ink)]">
              {data.pipelineSnapshot.ready}
            </p>
            <p className="text-[11px] text-[var(--ink-secondary)]">Ready</p>
          </div>
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--accent-soft)] p-2.5">
            <p className="tabular-mono text-lg font-semibold text-[var(--accent)]">
              {data.pipelineSnapshot.submitted}
            </p>
            <p className="text-[11px] text-[var(--accent)] font-medium">
              Submitted
            </p>
          </div>
        </div>
        <p className="text-[11px] text-[var(--ink-secondary)]">
          {data.pipelineSnapshot.nextActionLabel}
        </p>
      </Card>
    </section>
  );
}

const SHORTCUTS = [
  ["j / ↓", "Move to next opportunity"],
  ["k / ↑", "Move to previous opportunity"],
  ["Enter", "Open selected original posting"],
  ["s", "Save or unsave selected opportunity"],
  ["/", "Focus search input"],
  ["Esc", "Close active drawer or modal"],
] as const;

export function ShortcutsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Keyboard shortcuts"
      subtitle="Navigate matches without leaving the keyboard"
    >
      <dl className="divide-y divide-[var(--border)] text-xs">
        {SHORTCUTS.map(([keys, desc]) => (
          <div
            key={keys}
            className="flex items-center justify-between py-2.5 gap-4"
          >
            <dt className="text-[var(--ink-secondary)]">{desc}</dt>
            <dd>
              <kbd className="rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-0.5 tabular-mono text-[11px] font-medium text-[var(--ink)]">
                {keys}
              </kbd>
            </dd>
          </div>
        ))}
      </dl>
    </Drawer>
  );
}
