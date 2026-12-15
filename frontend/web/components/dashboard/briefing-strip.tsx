"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import {
  emptyState,
  readRepliesState,
  subscribeReplies,
  unreadReplyCount,
} from "@/lib/replies/store";

const DISMISS_KEY = "oh:briefing-dismissed";
const DISMISS_EVENT = "oh:briefing-change";
const EMPTY_REPLIES = emptyState();

function subscribeDismiss(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(DISMISS_EVENT, onChange);
  return () => window.removeEventListener(DISMISS_EVENT, onChange);
}

function readDismissed(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

export function BriefingStrip({
  urgentDeadlines,
  pendingCvSuggestions,
}: {
  urgentDeadlines: number;
  pendingCvSuggestions: number;
}) {
  const dismissed = useSyncExternalStore(subscribeDismiss, readDismissed, () => true);
  const repliesState = useSyncExternalStore(
    subscribeReplies,
    readRepliesState,
    () => EMPTY_REPLIES
  );
  const unreadReplies = unreadReplyCount(repliesState);

  if (dismissed) return null;

  let focus: {
    label: string;
    message: string;
    cta: string;
    href: string;
  } | null = null;

  if (urgentDeadlines > 0) {
    focus = {
      label: "Closing soon",
      message: `${urgentDeadlines} saved ${urgentDeadlines === 1 ? "deadline closes" : "deadlines close"} within 7 days.`,
      cta: "Open Pipeline",
      href: "/pipeline?kpi=closing_soon",
    };
  } else if (unreadReplies > 0) {
    focus = {
      label: "Employer replies",
      message: `You have ${unreadReplies} unread employer ${unreadReplies === 1 ? "reply" : "replies"} waiting for review.`,
      cta: "Open Replies",
      href: "/replies",
    };
  } else if (pendingCvSuggestions > 0) {
    focus = {
      label: "CV review",
      message: `${pendingCvSuggestions} extracted CV ${pendingCvSuggestions === 1 ? "detail needs" : "details need"} your confirmation.`,
      cta: "Review CV",
      href: "/profile?tab=documents",
    };
  }

  if (!focus) return null;

  function handleDismiss() {
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
      window.dispatchEvent(new Event(DISMISS_EVENT));
    } catch {
      // ignore storage errors
    }
  }

  return (
    <section
      aria-label="Today's focus"
      className="rounded-[12px] border border-[var(--ink-panel-frame)] bg-[var(--ink-panel)] text-[var(--ink-panel-fg)] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
        <span className="rounded-[6px] border border-[var(--ink-panel-frame)] bg-black/20 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-panel-muted)] shrink-0">
          {focus.label}
        </span>
        <p className="text-xs sm:text-sm text-[var(--ink-panel-fg)] text-pretty">
          {focus.message}
        </p>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Link
          href={focus.href}
          className="inline-flex min-h-[36px] items-center justify-center rounded-[8px] bg-[var(--ink-panel-fg)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-panel)] hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-panel-fg)]"
        >
          {focus.cta} →
        </Link>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss notice"
          className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-xs text-[var(--ink-panel-muted)] hover:bg-white/10 hover:text-[var(--ink-panel-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-panel-fg)]"
        >
          ✕
        </button>
      </div>
    </section>
  );
}
