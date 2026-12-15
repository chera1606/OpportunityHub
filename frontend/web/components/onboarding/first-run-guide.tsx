"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { apiFetch } from "@/lib/api-browser";
import {
  countCompletedOnboardingSteps,
  ONBOARDING_STEPS,
  resolveActiveOnboardingStep,
  shouldShowFirstRunGuide,
  type OnboardingProgress,
} from "@/lib/onboarding-guide";

const DISMISS_KEY = "oh:onboarding-dismissed";
const SNOOZE_KEY = "oh:onboarding-snoozed";
const REPLAY_EVENT = "oh:onboarding-replay";
const STORAGE_EVENT = "oh:onboarding-change";

function subscribeGuide(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onChange);
  window.addEventListener(STORAGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(STORAGE_EVENT, onChange);
  };
}

function readDismissed(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function readSnoozed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(SNOOZE_KEY) === "1";
  } catch {
    return false;
  }
}

export function triggerOnboardingReplay() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DISMISS_KEY);
    window.sessionStorage.removeItem(SNOOZE_KEY);
    window.dispatchEvent(new Event(REPLAY_EVENT));
    window.dispatchEvent(new Event(STORAGE_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function FirstRunGuide({
  progress,
  savedCount,
  onboardingCompletedAt,
}: {
  progress: OnboardingProgress;
  savedCount: number;
  onboardingCompletedAt: string | null;
}) {
  const pathname = usePathname();
  const dismissedLocally = useSyncExternalStore(
    subscribeGuide,
    readDismissed,
    () => true
  );
  const snoozedSession = useSyncExternalStore(
    subscribeGuide,
    readSnoozed,
    () => false
  );
  const [replayed, setReplayed] = useState(false);
  const [celebrating, setCelebrating] = useState(false);

  useEffect(() => {
    function onReplay() {
      setReplayed(true);
      setCelebrating(false);
    }
    window.addEventListener(REPLAY_EVENT, onReplay);
    return () => window.removeEventListener(REPLAY_EVENT, onReplay);
  }, []);

  const activeStep = resolveActiveOnboardingStep(progress);
  const completedCount = countCompletedOnboardingSteps(progress);
  const allComplete = activeStep === null;

  useEffect(() => {
    if (!allComplete || onboardingCompletedAt || celebrating) return;
    const t = window.setTimeout(() => {
      setCelebrating(true);
      void apiFetch("/api/onboarding", {
        method: "POST",
        body: JSON.stringify({ action: "complete" }),
      }).catch(() => {});
    }, 0);
    return () => window.clearTimeout(t);
  }, [allComplete, onboardingCompletedAt, celebrating]);

  useEffect(() => {
    if (!celebrating) return;
    const t = window.setTimeout(() => {
      try {
        window.localStorage.setItem(DISMISS_KEY, "1");
        window.dispatchEvent(new Event(STORAGE_EVENT));
      } catch {
        // ignore
      }
      setReplayed(false);
      setCelebrating(false);
    }, 5000);
    return () => window.clearTimeout(t);
  }, [celebrating]);

  function handleDismissPermanent() {
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
      window.dispatchEvent(new Event(STORAGE_EVENT));
    } catch {
      // ignore
    }
    setReplayed(false);
    setCelebrating(false);
    void apiFetch("/api/onboarding", {
      method: "POST",
      body: JSON.stringify({ action: "dismiss" }),
    }).catch(() => {});
  }

  function handleRemindLater() {
    try {
      window.sessionStorage.setItem(SNOOZE_KEY, "1");
      window.dispatchEvent(new Event(STORAGE_EVENT));
    } catch {
      // ignore
    }
    setReplayed(false);
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        handleRemindLater();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const visible =
    celebrating ||
    shouldShowFirstRunGuide({
      onboardingCompletedAt,
      dismissedLocally,
      snoozedSession,
      savedCount,
      replayed,
    });

  if (!visible) return null;

  const displayStep = activeStep ?? ONBOARDING_STEPS[0];
  const onTargetRoute = pathname === displayStep.route;

  return (
    <aside
      role="region"
      aria-label="Getting started guide"
      aria-live="polite"
      className="fixed bottom-[calc(64px+12px+env(safe-area-inset-bottom))] md:bottom-5 right-4 left-4 md:left-auto md:w-[360px] z-40 rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] p-4 shadow-[var(--shadow-overlay)] space-y-3"
    >
      {celebrating ? (
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
              3 OF 3 COMPLETE
            </p>
            <p className="text-xs font-semibold text-[var(--ink)]">
              You&apos;re all set — your hub is ready.
            </p>
            <p className="text-[11px] leading-snug text-[var(--ink-muted)]">
              Connect Gmail under Profile → Preferences and employer replies
              get drafted for your approval.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDismissPermanent}
            className="min-h-[32px] rounded-[6px] px-2.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]"
          >
            Hide
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
              {displayStep.chapter} · {completedCount}/{ONBOARDING_STEPS.length} DONE
            </span>
            <button
              type="button"
              onClick={handleDismissPermanent}
              aria-label="Skip getting started guide"
              className="rounded-[6px] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
            >
              Skip guide
            </button>
          </div>

          <div
            className="grid grid-cols-3 gap-1"
            aria-hidden="true"
          >
            {ONBOARDING_STEPS.map((s) => (
              <span
                key={s.id}
                className={`h-1 rounded-[6px] ${
                  s.stepNumber <= completedCount
                    ? "bg-[var(--accent)]"
                    : s.id === displayStep.id
                      ? "bg-[var(--accent)]/45"
                      : "bg-[var(--surface-subtle)]"
                }`}
              />
            ))}
          </div>

          <p className="text-xs leading-relaxed text-[var(--ink)]">
            {displayStep.message}
          </p>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleRemindLater}
              className="min-h-[36px] rounded-[6px] px-2 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
            >
              Remind me later
            </button>

            {onTargetRoute ? (
              <span className="text-[11px] font-medium text-[var(--accent)]">
                You&apos;re here — complete this step above
              </span>
            ) : (
              <Link
                href={displayStep.route}
                className="inline-flex min-h-[36px] items-center rounded-[8px] bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {displayStep.ctaLabel} →
              </Link>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
