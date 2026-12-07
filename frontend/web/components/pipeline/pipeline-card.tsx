"use client";

import { getDeadlineSummary } from "@/lib/deadline-utils";
import {
  PIPELINE_STATUSES,
  type PipelineStatus,
  type SubmissionChannel,
} from "@/lib/types/pipeline";
import {
  CHANNEL_LABELS,
  computePrepProgress,
  resolvePipelineOutcomeToken,
  type SavedOpportunityItem,
} from "@/components/pipeline/pipeline-helpers";
import { Badge } from "@/components/ui/badge";
import { UI_SELECT_CLASS } from "@/components/ui/form-field";
import { StatusPill } from "@/components/ui/status-pill";

function getOrgMonogram(org: string): string {
  const words = org.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "OP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
}

function ReadinessRing({
  percent,
  submitted,
}: {
  percent: number;
  submitted: boolean;
}) {
  const size = 40;
  const stroke = 3.5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (percent / 100) * c;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      title={`Application readiness: ${percent}%`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--surface-subtle)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={submitted || percent >= 75 ? "var(--accent)" : "var(--ink-secondary)"}
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center tabular-mono text-[10px] font-semibold text-[var(--ink)]">
        {submitted ? "Done" : `${percent}%`}
      </span>
    </div>
  );
}

export function PipelineCard({
  item,
  serverNowMs,
  variant = "studio",
  urgentHighlight = false,
  busy = false,
  onOpenDrawer,
  onMoveStage,
  onDelete,
  onDragStart,
}: {
  item: SavedOpportunityItem;
  serverNowMs: number;
  variant?: "studio" | "compact";
  urgentHighlight?: boolean;
  busy?: boolean;
  onOpenDrawer: () => void;
  onMoveStage: (nextStage: PipelineStatus) => void;
  onDelete: () => void;
  onDragStart?: () => void;
}) {
  const dl = getDeadlineSummary(item.deadline, item.status, serverNowMs);
  const outcome = resolvePipelineOutcomeToken(item);
  const doneCount = item.checklist.filter((c) => c.done).length;
  const totalCount = item.checklist.length;
  const progress = computePrepProgress(item);
  const channelLabel =
    CHANNEL_LABELS[item.submissionChannel as SubmissionChannel] ?? "Web form";
  const monogram = getOrgMonogram(item.organization);

  if (variant === "compact") {
    return (
      <article
        draggable={Boolean(onDragStart)}
        onDragStart={onDragStart}
        className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-2.5 hover:border-[var(--border-strong)] transition-colors"
      >
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={onOpenDrawer}
            className="text-left min-w-0 flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px]"
          >
            <h3 className="text-sm font-semibold text-[var(--ink)] leading-snug">
              {item.title}
            </h3>
            <p className="text-xs text-[var(--ink-secondary)]">
              {item.organization}
            </p>
          </button>

          <button
            type="button"
            onClick={onDelete}
            disabled={busy}
            aria-label={`Remove ${item.title} from pipeline`}
            className="min-h-[32px] min-w-[32px] rounded-[6px] px-1.5 text-xs text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--status-missing-fg)]"
          >
            ×
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <StatusPill token={outcome.token} label={outcome.label} />
          {dl.urgency === "urgent" ? (
            <StatusPill token="CLOSING_SOON" mono label={dl.label} />
          ) : dl.urgency === "overdue" ? (
            <StatusPill token="EXPIRED" mono label={dl.label} />
          ) : (
            <Badge mono>{dl.label}</Badge>
          )}
          {totalCount > 0 ? (
            <Badge mono>
              {doneCount}/{totalCount} steps
            </Badge>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border)]">
          <select
            aria-label={`Move ${item.title} to stage`}
            disabled={busy}
            value={item.status}
            onChange={(e) => onMoveStage(e.target.value as PipelineStatus)}
            className={`${UI_SELECT_CLASS} !w-auto max-w-[130px] text-xs !py-1`}
          >
            {PIPELINE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onOpenDrawer}
            className="rounded-[6px] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)] hover:opacity-90"
          >
            Open studio →
          </button>
        </div>
      </article>
    );
  }

  return (
    <article
      tabIndex={0}
      onClick={onOpenDrawer}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenDrawer();
        }
      }}
      className={`group flex flex-col justify-between rounded-[12px] border p-4 sm:p-5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
        urgentHighlight
          ? "border-[var(--status-closing-border)] bg-[var(--surface)] hover:border-[var(--accent)]"
          : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-muted)]/35"
      }`}
    >
      <div className="space-y-3">
        {/* Top Badges + Readiness Ring */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5">
            {urgentHighlight ? (
              <StatusPill token="CLOSING_SOON" mono label={dl.label} />
            ) : dl.urgency === "urgent" ? (
              <StatusPill token="CLOSING_SOON" mono label={dl.label} />
            ) : dl.urgency === "overdue" ? (
              <StatusPill token="EXPIRED" mono label={dl.label} />
            ) : (
              <Badge mono>{dl.label}</Badge>
            )}
            <StatusPill token={outcome.token} label={outcome.label} />
            <Badge>{channelLabel}</Badge>
            {item.outcomeStage && item.outcomeStage !== "Pending" ? (
              <Badge tone="accent">{item.outcomeStage}</Badge>
            ) : null}
          </div>

          <ReadinessRing
            percent={progress.percent}
            submitted={item.status === "Submitted"}
          />
        </div>

        {/* Title & Organization */}
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] font-mono text-xs font-semibold text-[var(--ink-secondary)]"
          >
            {monogram}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold text-[var(--ink)] leading-snug group-hover:text-[var(--accent)] transition-colors">
              {item.title}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              <span className="font-medium text-[var(--ink)]">
                {item.organization}
              </span>
              {" · "}
              {item.opportunityType}
              {totalCount > 0
                ? ` · ${doneCount}/${totalCount} checklist done`
                : ""}
            </p>
          </div>
        </div>

        {/* 4-Step Launchpad Readiness Track */}
        <div className="space-y-1.5">
          <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
            {[1, 2, 3, 4].map((step) => (
              <span
                key={step}
                className={`h-1.5 rounded-[4px] transition-colors ${
                  step <= progress.completedSteps
                    ? "bg-[var(--accent)]"
                    : "bg-[var(--surface-subtle)]"
                }`}
              />
            ))}
          </div>
          <div className="flex items-center justify-between text-[11px] text-[var(--ink-secondary)]">
            <span>Next: {progress.nextLabel}</span>
            <span className="font-medium text-[var(--ink)]">
              {item.prepApproved
                ? "Draft approved ✓"
                : item.prepPack
                  ? "Draft ready to review"
                  : "No draft yet"}
            </span>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div
        className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <select
            aria-label={`Move ${item.title} to stage`}
            disabled={busy}
            value={item.status}
            onChange={(e) => onMoveStage(e.target.value as PipelineStatus)}
            className={`${UI_SELECT_CLASS} !w-auto max-w-full text-xs !py-1`}
          >
            {PIPELINE_STATUSES.map((st) => (
              <option key={st} value={st}>
                Stage: {st}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onDelete}
            disabled={busy}
            aria-label={`Remove ${item.title} from pipeline`}
            className="rounded-[6px] px-2 py-1 text-xs text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--status-missing-fg)]"
          >
            Remove
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenDrawer}
          className="rounded-[6px] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] hover:opacity-90 transition-opacity"
        >
          {item.prepPack ? "Review & submit →" : "Prepare application →"}
        </button>
      </div>
    </article>
  );
}
