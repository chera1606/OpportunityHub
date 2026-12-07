import type { ReactNode } from "react";

export function Section({
  title,
  helperText,
  action,
  children,
  className = "",
}: {
  title: string;
  helperText?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <h2 className="text-base font-semibold text-[var(--ink)]">{title}</h2>
          {helperText ? (
            <p className="text-xs text-[var(--ink-secondary)]">{helperText}</p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>

      <div>{children}</div>
    </section>
  );
}
