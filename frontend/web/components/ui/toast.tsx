"use client";

import Link from "next/link";

export interface ToastAction {
  label: string;
  onClick?: () => void;
  href?: string;
}

export function Toast({
  message,
  tone = "neutral",
  action,
  onDismiss,
}: {
  message: string;
  tone?: "neutral" | "error";
  action?: ToastAction;
  onDismiss: () => void;
}) {
  const surfaceCls =
    tone === "error"
      ? "border-[var(--status-missing-border)] bg-[var(--status-missing-bg)] text-[var(--status-missing-fg)]"
      : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)]";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-[calc(64px+16px+env(safe-area-inset-bottom))] lg:bottom-6 right-4 lg:right-6 z-50 flex max-w-md items-center gap-3 rounded-[8px] border px-4 py-3 text-xs font-medium shadow-[var(--shadow-overlay)] ${surfaceCls}`}
    >
      <span className="flex-1 wrap-anywhere">{message}</span>
      {action ? (
        action.href ? (
          <Link
            href={action.href}
            className="shrink-0 min-h-[44px] lg:min-h-[32px] inline-flex items-center font-semibold text-[var(--accent)] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px]"
          >
            {action.label}
          </Link>
        ) : (
          <button
            type="button"
            onClick={action.onClick}
            className="shrink-0 min-h-[44px] lg:min-h-[32px] inline-flex items-center font-semibold text-[var(--accent)] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px]"
          >
            {action.label}
          </button>
        )
      ) : null}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="min-h-[44px] min-w-[44px] lg:min-h-[32px] lg:min-w-[32px] inline-flex items-center justify-center rounded-[6px] text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        ✕
      </button>
    </div>
  );
}
