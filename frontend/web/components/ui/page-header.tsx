import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  eyebrow,
  action,
  backHref,
  backLabel,
  breadcrumb,
  below,
}: {
  title: string;
  description: string;
  eyebrow?: string;
  action?: ReactNode;
  backHref?: string | null;
  backLabel?: string;
  breadcrumb?: string;
  below?: ReactNode;
}) {
  return (
    <header className="space-y-4 border-b border-[var(--border)] pb-5">
      {backHref || breadcrumb || eyebrow ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          {backHref ? (
            <Link
              href={backHref}
              className="inline-flex min-h-[44px] sm:min-h-[32px] items-center font-medium text-[var(--accent)] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px]"
            >
              ← {backLabel || "Back"}
            </Link>
          ) : eyebrow ? (
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
              {eyebrow}
            </span>
          ) : (
            <span className="tabular-mono text-[var(--ink-muted)]">
              {breadcrumb}
            </span>
          )}
        </div>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 min-w-0">
          <h1 className="font-serif-display text-2xl sm:text-3xl leading-tight tracking-tight text-[var(--ink)]">
            {title}
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] text-pretty">
            {description}
          </p>
        </div>

        {action ? (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {action}
          </div>
        ) : null}
      </div>

      {below ? <div>{below}</div> : null}
    </header>
  );
}
