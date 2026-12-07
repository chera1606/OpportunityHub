"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export type InlineStatusVariant = "info" | "warning" | "error" | "success";

const VARIANT_STYLES: Record<
  InlineStatusVariant,
  { container: string; iconKind: "info" | "warning" | "error" | "success" }
> = {
  info: {
    container:
      "border-[var(--border-strong)] bg-[var(--surface-muted)] text-[var(--ink)]",
    iconKind: "info",
  },
  warning: {
    container:
      "border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)] text-[var(--status-confirm-fg)]",
    iconKind: "warning",
  },
  error: {
    container:
      "border-[var(--status-missing-border)] bg-[var(--status-missing-bg)] text-[var(--status-missing-fg)]",
    iconKind: "error",
  },
  success: {
    container:
      "border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] text-[var(--status-matched-fg)]",
    iconKind: "success",
  },
};

function BannerIcon({ kind }: { kind: InlineStatusVariant }) {
  const cls = "h-4 w-4 shrink-0 mt-0.5";
  switch (kind) {
    case "info":
      return (
        <svg className={cls} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
          <circle cx="8" cy="8" r="6" />
          <path d="M8 7.2v3.6" strokeLinecap="round" />
          <circle cx="8" cy="4.9" r="0.6" fill="currentColor" stroke="none" />
        </svg>
      );
    case "warning":
      return (
        <svg className={cls} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
          <path d="M8 2.3 14 13H2L8 2.3Z" strokeLinejoin="round" />
          <path d="M8 6.2v3.1" strokeLinecap="round" />
          <circle cx="8" cy="11.2" r="0.6" fill="currentColor" stroke="none" />
        </svg>
      );
    case "error":
      return (
        <svg className={cls} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
          <circle cx="8" cy="8" r="6" />
          <path d="m5.8 5.8 4.4 4.4m0-4.4-4.4 4.4" strokeLinecap="round" />
        </svg>
      );
    case "success":
      return (
        <svg className={cls} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
          <circle cx="8" cy="8" r="6" />
          <path d="m5.5 8.2 1.7 1.7 3.4-3.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

export function InlineStatus({
  variant = "info",
  title,
  message,
  actionLabel,
  actionHref,
  onAction,
}: {
  variant?: InlineStatusVariant;
  title?: string;
  message: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}) {
  const style = VARIANT_STYLES[variant];
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`rounded-[8px] border px-3.5 py-2.5 flex flex-wrap items-start justify-between gap-3 text-sm ${style.container}`}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <BannerIcon kind={style.iconKind} />
        <div className="min-w-0 space-y-0.5">
          {title ? <p className="font-semibold text-xs">{title}</p> : null}
          <p className="text-xs leading-relaxed">{message}</p>
        </div>
      </div>

      {actionLabel && actionHref ? (
        <Link
          href={actionHref}
          className="shrink-0 text-xs font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px]"
        >
          {actionLabel}
        </Link>
      ) : actionLabel && onAction ? (
        <Button
          variant="secondary"
          size="sm"
          className="min-h-[36px] sm:min-h-[28px]"
          onClick={onAction}
        >
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}

export { InlineStatus as Banner };
