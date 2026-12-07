"use client";

import type { KeyboardEvent } from "react";

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

export function Tabs<T extends string>({
  items,
  activeTab,
  onChange,
  variant = "underline",
  ariaLabel,
  idPrefix = "tab",
}: {
  items: ReadonlyArray<TabItem<T>>;
  activeTab: T;
  onChange: (id: T) => void;
  variant?: "underline" | "segmented";
  ariaLabel: string;
  idPrefix?: string;
}) {
  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const delta = e.key === "ArrowRight" ? 1 : -1;
    const nextIdx = (idx + delta + items.length) % items.length;
    const nextItem = items[nextIdx];
    if (nextItem) {
      onChange(nextItem.id);
      document.getElementById(`${idPrefix}-${nextItem.id}`)?.focus();
    }
  }

  if (variant === "segmented") {
    return (
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="inline-flex flex-wrap items-center gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-1"
      >
        {items.map((item, idx) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              id={`${idPrefix}-${item.id}`}
              role="tab"
              type="button"
              aria-selected={isActive}
              aria-controls={`${idPrefix}-panel-${item.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange(item.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`min-h-[44px] sm:min-h-[30px] inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                isActive
                  ? "bg-[var(--surface)] text-[var(--ink)] border border-[var(--border)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink)] border border-transparent"
              }`}
            >
              <span>{item.label}</span>
              {typeof item.count === "number" ? (
                <span className="tabular-mono text-[11px] text-[var(--ink-muted)]">
                  {item.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex flex-wrap gap-1 border-b border-[var(--border)]"
    >
      {items.map((item, idx) => {
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            id={`${idPrefix}-${item.id}`}
            role="tab"
            type="button"
            aria-selected={isActive}
            aria-controls={`${idPrefix}-panel-${item.id}`}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              isActive
                ? "border-[var(--accent)] text-[var(--ink)]"
                : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink)]"
            }`}
          >
            <span>{item.label}</span>
            {typeof item.count === "number" ? (
              <span className="tabular-mono text-[11px] text-[var(--ink-muted)]">
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
