"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { apiFetch } from "@/lib/api-browser";
import {
  canShowCoachmark,
  DEFAULT_ONBOARDING_STATE,
  markCoachmarkSeen,
  readOnboardingState,
  subscribeOnboarding,
  updateOnboardingState,
} from "@/lib/onboarding-store";
import { Button } from "@/components/ui/button";

export function GuidedCoachmark({
  id,
  userId,
  title,
  message,
  onboardingCompletedAt,
  savedCount,
  eligible = true,
  align = "right",
}: {
  id: string;
  userId: string;
  title: string;
  message: string;
  onboardingCompletedAt: string | null;
  savedCount: number;
  eligible?: boolean;
  align?: "left" | "right";
}) {
  const state = useSyncExternalStore(
    subscribeOnboarding,
    () => readOnboardingState(userId),
    () => DEFAULT_ONBOARDING_STATE
  );

  const boxRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const visible =
    eligible &&
    Boolean(userId) &&
    canShowCoachmark({
      id,
      state,
      onboardingCompletedAt,
      savedCount,
    });

  useEffect(() => {
    if (!visible) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const t = window.setTimeout(() => {
      boxRef.current?.focus();
    }, 50);
    return () => window.clearTimeout(t);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        markCoachmarkSeen(userId, id);
        previousFocusRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, userId, id]);

  if (!visible) return null;

  function handleGotIt() {
    markCoachmarkSeen(userId, id);
    previousFocusRef.current?.focus();
  }

  function handleSkipTour() {
    updateOnboardingState(userId, {
      optedOutPermanently: true,
      journeyDismissed: true,
      welcomeSkipped: true,
    });
    void apiFetch("/api/onboarding", {
      method: "POST",
      body: JSON.stringify({ action: "dismiss" }),
    }).catch(() => {});
    previousFocusRef.current?.focus();
  }

  return (
    <div
      ref={boxRef}
      tabIndex={-1}
      role="region"
      aria-label={`Tip: ${title}`}
      aria-live="polite"
      className={`z-30 mt-2 w-[min(280px,calc(100vw-2rem))] rounded-[12px] border border-[var(--accent)] bg-[var(--surface)] p-3.5 space-y-2 shadow-[var(--shadow-overlay)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:absolute sm:top-full ${
        align === "left" ? "sm:left-0" : "sm:right-0"
      }`}
    >
      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
        {title}
      </p>
      <p className="text-xs leading-relaxed text-[var(--ink)] text-pretty">
        {message}
      </p>
      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={handleSkipTour}
          className="min-h-[36px] rounded-[6px] px-2 text-xs text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          Skip tour
        </button>
        <Button
          variant="primary"
          size="sm"
          onClick={handleGotIt}
          className="min-h-[36px]"
        >
          Got it
        </Button>
      </div>
    </div>
  );
}
