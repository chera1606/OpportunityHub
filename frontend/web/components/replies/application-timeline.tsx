import { TIMELINE_LABEL, type SavedApplicationOption } from "@/lib/replies/types";
import { buildApplicationTimeline } from "@/lib/replies/timeline";
import type { EmployerReply } from "@/lib/replies/types";

function formatWhen(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function ApplicationTimeline({
  application,
  replies,
  compact = false,
}: {
  application: SavedApplicationOption;
  replies: EmployerReply[];
  compact?: boolean;
}) {
  const nodes = buildApplicationTimeline(application, replies);

  return (
    <ol
      className={`grid gap-2 ${compact ? "grid-cols-5" : "grid-cols-1 sm:grid-cols-5"}`}
      aria-label={`${application.title} timeline`}
    >
      {nodes.map((node, idx) => {
        const tone =
          node.status === "done"
            ? "border-[var(--status-matched-border)] bg-[var(--status-matched-bg)]"
            : node.status === "current"
              ? "border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)]"
              : "border-[var(--border)] bg-[var(--surface-muted)]";
        const labelTone =
          node.status === "upcoming"
            ? "text-[var(--ink-muted)]"
            : node.status === "current"
              ? "text-[var(--status-confirm-fg)]"
              : "text-[var(--status-matched-fg)]";
        return (
          <li
            key={node.stage}
            className={`rounded-[8px] border px-2.5 py-2 min-w-0 ${tone}`}
          >
            <p
              className={`font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${labelTone}`}
            >
              {idx + 1}. {TIMELINE_LABEL[node.stage]}
            </p>
            {!compact ? (
              <p className="mt-1 text-[11px] leading-snug text-[var(--ink-secondary)] text-pretty">
                {node.note || node.label}
              </p>
            ) : null}
            {node.at ? (
              <p className="mt-1 tabular-mono text-[10px] text-[var(--ink-muted)]">
                {formatWhen(node.at)}
              </p>
            ) : (
              <p className="mt-1 text-[10px] text-[var(--ink-muted)]">
                {node.status === "upcoming" ? "Waiting" : "—"}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
