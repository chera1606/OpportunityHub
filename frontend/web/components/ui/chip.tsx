"use client";

import type { ReactNode } from "react";

export function Chip({
  label,
  selected = false,
  onClick,
  onRemove,
  icon,
  className = "",
}: {
  label: string;
  selected?: boolean;
  onClick?: () => void;
  onRemove?: () => void;
  icon?: ReactNode;
  className?: string;
}) {
  const baseCls =
    "inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-xs font-medium transition-colors";
  const stateCls = selected
    ? "border-[var(--accent)] bg-[var(--surface-muted)] text-[var(--ink)] ring-1 ring-[var(--accent)]"
    : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--ink-secondary)]";

  if (onClick) {
    return (
      <button
        type="button"
        suppressHydrationWarning
        aria-pressed={selected}
        onClick={onClick}
        className={`min-h-[44px] sm:min-h-[28px] cursor-pointer hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${baseCls} ${stateCls} ${className}`}
      >
        {icon}
        <span>{label}</span>
      </button>
    );
  }

  return (
    <span className={`${baseCls} ${stateCls} ${className}`}>
      {icon}
      <span>{label}</span>
      {onRemove ? (
        <button
          type="button"
          suppressHydrationWarning
          onClick={onRemove}
          aria-label={`Remove ${label}`}
          className="ml-0.5 inline-flex min-h-[24px] min-w-[24px] items-center justify-center rounded-[6px] text-[var(--ink-muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          ×
        </button>
      ) : null}
    </span>
  );
}
