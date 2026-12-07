import type { ReactNode } from "react";

export const UI_INPUT_CLASS =
  "min-h-[44px] sm:min-h-[36px] w-full rounded-[6px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-base sm:text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50";

export const UI_TEXTAREA_CLASS =
  "w-full rounded-[6px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-base sm:text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50";

export const UI_SELECT_CLASS =
  "min-h-[44px] sm:min-h-[36px] w-full rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base sm:text-sm text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50";

export function FormField({
  label,
  htmlFor,
  helperText,
  error,
  required = false,
  trailingMeta,
  children,
}: {
  label: string;
  htmlFor?: string;
  helperText?: string;
  error?: string | null;
  required?: boolean;
  trailingMeta?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label
          htmlFor={htmlFor}
          className="text-xs font-medium text-[var(--ink)]"
        >
          <span>{label}</span>
          {required ? (
            <span
              aria-hidden="true"
              className="ml-1 text-[var(--status-missing-fg)]"
            >
              *
            </span>
          ) : null}
        </label>
        {trailingMeta ? (
          <span className="text-[11px] text-[var(--ink-muted)]">
            {trailingMeta}
          </span>
        ) : null}
      </div>

      {children}

      {error ? (
        <p
          role="alert"
          className="text-xs font-medium text-[var(--status-missing-fg)]"
        >
          {error}
        </p>
      ) : helperText ? (
        <p className="text-xs text-[var(--ink-secondary)]">{helperText}</p>
      ) : null}
    </div>
  );
}
