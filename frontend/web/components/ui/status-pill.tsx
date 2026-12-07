import type { ReactNode } from "react";

export type StatusToken =
  | "MATCHED"
  | "NEEDS_CONFIRMATION"
  | "MISSING"
  | "EXPIRED"
  | "CLOSING_SOON"
  | "OFFICIAL"
  | "COMMUNITY"
  | "UNVERIFIED";

interface TokenMeta {
  defaultLabel: string;
  bg: string;
  fg: string;
  border: string;
  icon: "check" | "question" | "cross" | "clock" | "shield" | "users" | "alert";
}

const TOKEN_CONFIG: Record<StatusToken, TokenMeta> = {
  MATCHED: {
    defaultLabel: "Matches your profile",
    bg: "bg-[var(--status-matched-bg)]",
    fg: "text-[var(--status-matched-fg)]",
    border: "border-[var(--status-matched-border)]",
    icon: "check",
  },
  NEEDS_CONFIRMATION: {
    defaultLabel: "We need one answer",
    bg: "bg-[var(--status-confirm-bg)]",
    fg: "text-[var(--status-confirm-fg)]",
    border: "border-[var(--status-confirm-border)]",
    icon: "question",
  },
  MISSING: {
    defaultLabel: "Not eligible",
    bg: "bg-[var(--status-missing-bg)]",
    fg: "text-[var(--status-missing-fg)]",
    border: "border-[var(--status-missing-border)]",
    icon: "cross",
  },
  EXPIRED: {
    defaultLabel: "Expired",
    bg: "bg-[var(--status-expired-bg)]",
    fg: "text-[var(--status-expired-fg)]",
    border: "border-[var(--status-expired-border)]",
    icon: "clock",
  },
  CLOSING_SOON: {
    defaultLabel: "Closing soon",
    bg: "bg-[var(--status-closing-bg)]",
    fg: "text-[var(--status-closing-fg)]",
    border: "border-[var(--status-closing-border)]",
    icon: "clock",
  },
  OFFICIAL: {
    defaultLabel: "Official",
    bg: "bg-[var(--status-matched-bg)]",
    fg: "text-[var(--status-matched-fg)]",
    border: "border-[var(--status-matched-border)]",
    icon: "shield",
  },
  COMMUNITY: {
    defaultLabel: "Community",
    bg: "bg-[var(--surface-muted)]",
    fg: "text-[var(--ink-secondary)]",
    border: "border-[var(--border)]",
    icon: "users",
  },
  UNVERIFIED: {
    defaultLabel: "Unverified",
    bg: "bg-[var(--status-confirm-bg)]",
    fg: "text-[var(--status-confirm-fg)]",
    border: "border-[var(--status-confirm-border)]",
    icon: "alert",
  },
};

function StatusIcon({ kind }: { kind: TokenMeta["icon"] }) {
  const cls = "h-3 w-3 shrink-0";
  switch (kind) {
    case "check":
      return (
        <svg className={cls} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path d="M3.5 8.5 6.5 11.5 12.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "question":
      return (
        <svg className={cls} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
          <circle cx="8" cy="8" r="6" />
          <path d="M6.4 6.2a1.7 1.7 0 0 1 3.2.7c0 1.1-1.6 1.4-1.6 2.5" strokeLinecap="round" />
          <circle cx="8" cy="11.8" r="0.6" fill="currentColor" stroke="none" />
        </svg>
      );
    case "cross":
      return (
        <svg className={cls} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
          <path d="m4.5 4.5 7 7m0-7-7 7" strokeLinecap="round" />
        </svg>
      );
    case "clock":
      return (
        <svg className={cls} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
          <circle cx="8" cy="8" r="6" />
          <path d="M8 4.8V8l2.2 1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "shield":
      return (
        <svg className={cls} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
          <path d="M8 2 13 4v3.8c0 3.1-2.1 5.3-5 6.2-2.9-.9-5-3.1-5-6.2V4l5-2Z" strokeLinejoin="round" />
          <path d="m6 8 1.5 1.5L10.5 6.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "users":
      return (
        <svg className={cls} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
          <circle cx="6" cy="6" r="2.2" />
          <path d="M2.2 13c.5-2 2-3 3.8-3s3.3 1 3.8 3" strokeLinecap="round" />
          <circle cx="11.3" cy="6.4" r="1.7" />
          <path d="M11 10.2c1.4.2 2.4 1.1 2.8 2.8" strokeLinecap="round" />
        </svg>
      );
    case "alert":
      return (
        <svg className={cls} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
          <path d="M8 2.3 14 13H2L8 2.3Z" strokeLinejoin="round" />
          <path d="M8 6.3v3.2" strokeLinecap="round" />
          <circle cx="8" cy="11.3" r="0.6" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}

export function StatusPill({
  token,
  label,
  mono = false,
  className = "",
  children,
}: {
  token: StatusToken;
  label?: string;
  mono?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const cfg = TOKEN_CONFIG[token];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium leading-tight ${
        mono ? "tabular-mono" : ""
      } ${cfg.bg} ${cfg.fg} ${cfg.border} ${className}`}
    >
      <StatusIcon kind={cfg.icon} />
      <span>{children ?? label ?? cfg.defaultLabel}</span>
    </span>
  );
}
