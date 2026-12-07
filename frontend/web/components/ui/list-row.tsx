"use client";

import type { ReactNode } from "react";

export function ListRow({
  leading,
  title,
  meta,
  status,
  trailing,
  below,
  selected = false,
  onClick,
}: {
  leading?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  status?: ReactNode;
  trailing?: ReactNode;
  below?: ReactNode;
  selected?: boolean;
  onClick?: () => void;
}) {
  const interactiveCls = onClick
    ? "cursor-pointer hover:bg-[var(--surface-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
    : "";
  const selectedCls = selected
    ? "border-l-2 border-l-[var(--accent)] bg-[var(--surface-muted)]"
    : "";

  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`py-3.5 px-2.5 rounded-[8px] transition-colors space-y-2 ${interactiveCls} ${selectedCls}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          {leading ? (
            <div className="mt-0.5 shrink-0 text-[var(--ink-secondary)]">
              {leading}
            </div>
          ) : null}
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-[var(--ink)]">
                {title}
              </span>
              {status ? <span className="shrink-0">{status}</span> : null}
            </div>
            {meta ? (
              <div className="text-xs text-[var(--ink-secondary)] truncate">
                {meta}
              </div>
            ) : null}
          </div>
        </div>

        {trailing ? (
          <div
            className="flex flex-wrap items-center gap-2 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {trailing}
          </div>
        ) : null}
      </div>

      {below ? <div className="sm:pl-11">{below}</div> : null}
    </div>
  );
}
