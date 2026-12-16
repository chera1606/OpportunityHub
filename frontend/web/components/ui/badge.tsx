import type { HTMLAttributes, ReactNode } from "react";

export type BadgeTone = "neutral" | "dashed" | "accent";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral:
    "bg-[var(--surface-muted)] text-[var(--ink-secondary)] border border-[var(--border)]",
  dashed:
    "bg-transparent text-[var(--ink-muted)] border border-dashed border-[var(--border-strong)]",
  accent:
    "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--status-matched-border)]",
};

export function Badge({
  tone = "neutral",
  mono = false,
  className = "",
  children,
  ...props
}: HTMLAttributes<HTMLSpanElement> & {
  tone?: BadgeTone;
  mono?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5 text-[11px] font-medium ${
        mono ? "tabular-mono" : ""
      } ${TONE_CLASSES[tone]} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}
