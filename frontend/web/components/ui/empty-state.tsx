"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  actionHref,
  onAction,
  secondaryActionLabel,
  secondaryActionHref,
  onSecondaryAction,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  secondaryActionHref?: string;
  onSecondaryAction?: () => void;
}) {
  return (
    <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-6 text-center space-y-3">
      {icon ? (
        <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--ink-secondary)]">
          {icon}
        </div>
      ) : null}
      <div className="space-y-1 max-w-md mx-auto">
        <h3 className="text-sm font-semibold text-[var(--ink)]">{title}</h3>
        <p className="text-sm text-[var(--ink-secondary)]">{description}</p>
      </div>
      {actionLabel || secondaryActionLabel ? (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {actionLabel && actionHref ? (
            <Link
              href={actionHref}
              className="min-h-[44px] sm:min-h-[34px] inline-flex items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              {actionLabel}
            </Link>
          ) : actionLabel && onAction ? (
            <Button
              variant="secondary"
              className="min-h-[44px] sm:min-h-[34px]"
              onClick={onAction}
            >
              {actionLabel}
            </Button>
          ) : null}

          {secondaryActionLabel && secondaryActionHref ? (
            <Link
              href={secondaryActionHref}
              className="min-h-[44px] sm:min-h-[34px] inline-flex items-center justify-center rounded-[8px] px-3 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              {secondaryActionLabel}
            </Link>
          ) : secondaryActionLabel && onSecondaryAction ? (
            <Button
              variant="ghost"
              className="min-h-[44px] sm:min-h-[34px]"
              onClick={onSecondaryAction}
            >
              {secondaryActionLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
