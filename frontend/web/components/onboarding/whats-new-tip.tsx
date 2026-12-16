"use client";

import { useSyncExternalStore } from "react";
import { apiFetch } from "@/lib/api-browser";
import {
  DEFAULT_ONBOARDING_STATE,
  markFeatureTipSeen,
  readOnboardingState,
  subscribeOnboarding,
} from "@/lib/onboarding-store";

export function WhatsNewTip({
  userId,
  tipId,
  title,
  message,
}: {
  userId: string;
  tipId: string;
  title: string;
  message: string;
}) {
  const state = useSyncExternalStore(
    subscribeOnboarding,
    () => readOnboardingState(userId),
    () => DEFAULT_ONBOARDING_STATE
  );

  if (!userId || state.seenFeatureTips.includes(tipId)) {
    return null;
  }

  function handleDismiss() {
    markFeatureTipSeen(userId, tipId);
    void apiFetch("/api/onboarding", {
      method: "POST",
      body: JSON.stringify({ action: "mark_tip_seen", tipId }),
    }).catch(() => {});
  }

  return (
    <aside
      aria-label="What's new"
      className="rounded-[12px] border border-[var(--status-matched-border)] bg-[var(--accent-soft)] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
        <span className="rounded-[6px] border border-[var(--status-matched-border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)] shrink-0">
          What&apos;s new
        </span>
        <p className="text-xs text-[var(--ink)] text-pretty">
          <strong className="font-semibold">{title}:</strong> {message}
        </p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        className="min-h-[36px] rounded-[6px] px-2.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        Got it
      </button>
    </aside>
  );
}
