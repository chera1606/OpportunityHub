"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import type {
  NextBestAction,
  SetupJourneyStep,
  TodayDeadlineItem,
  TodayMatchItem,
} from "@/lib/today-briefing";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatusPill } from "@/components/ui/status-pill";

const JOURNEY_DISMISS_KEY = "oh:today-journey-dismissed";
const JOURNEY_EVENT = "oh:journey-change";

function subscribeJourney(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onChange);
  window.addEventListener(JOURNEY_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(JOURNEY_EVENT, onChange);
  };
}

function readJourneyDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(JOURNEY_DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function getTimeGreeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function TodayWorkspace({
  firstName,
  readinessPercent,
  nextAction,
  journeySteps,
  deadlines,
  topMatches,
  pipelineCounts,
}: {
  firstName: string | null;
  readinessPercent: number;
  nextAction: NextBestAction;
  journeySteps: SetupJourneyStep[];
  deadlines: TodayDeadlineItem[];
  topMatches: TodayMatchItem[];
  pipelineCounts: {
    discovered: number;
    ready: number;
    submitted: number;
    waiting: number;
  };
}) {
  const [greetingPrefix, setGreetingPrefix] = useState("Welcome back");
  const dismissed = useSyncExternalStore(
    subscribeJourney,
    readJourneyDismissed,
    () => true
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      setGreetingPrefix(getTimeGreeting(new Date().getHours()));
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  function dismissJourney() {
    try {
      window.localStorage.setItem(JOURNEY_DISMISS_KEY, "1");
      window.dispatchEvent(new Event(JOURNEY_EVENT));
    } catch {
      // ignore storage errors
    }
  }

  const completedSteps = journeySteps.filter((s) => s.done).length;
  const showJourney = completedSteps < journeySteps.length && !dismissed;
  const heading = firstName ? `${greetingPrefix}, ${firstName}` : greetingPrefix;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="TODAY'S BRIEFING"
        title={heading}
        description="See where you stand, what needs attention today, and your single best next step."
        action={
          <Link
            href={nextAction.href}
            className="inline-flex min-h-[44px] sm:min-h-[38px] items-center justify-center rounded-[8px] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            {nextAction.ctaLabel}
          </Link>
        }
      />

      {/* Next Best Action Anchor */}
      <section aria-label="Recommended next step">
        <Card className="p-5 border-[var(--status-matched-border)] bg-[var(--accent-soft)]/55">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 min-w-0">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                NEXT BEST STEP
              </p>
              <h2 className="text-base sm:text-lg font-semibold text-[var(--ink)] text-balance">
                {nextAction.title}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--ink-secondary)] max-w-2xl text-pretty">
                {nextAction.description}
              </p>
            </div>
            <Link
              href={nextAction.href}
              className="inline-flex min-h-[44px] sm:min-h-[36px] shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              {nextAction.ctaLabel} →
            </Link>
          </div>
        </Card>
      </section>

      {/* Collapsible 4-Step Story Journey (auto-hides once 4/4 done) */}
      {showJourney ? (
        <section aria-label="How OpportunityHub works">
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="text-sm font-semibold text-[var(--ink)]">
                  Getting started ({completedSteps}/{journeySteps.length} complete)
                </h2>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Follow these 4 chapters once — this guide disappears automatically when you finish.
                </p>
              </div>
              <button
                type="button"
                onClick={dismissJourney}
                className="min-h-[36px] rounded-[6px] px-2.5 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                Skip guide
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {journeySteps.map((step) => (
                <Link
                  key={step.id}
                  href={step.href}
                  className={`flex flex-col justify-between gap-3 rounded-[8px] border p-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    step.done
                      ? "border-[var(--status-matched-border)] bg-[var(--status-matched-bg)]/50"
                      : "border-[var(--border)] bg-[var(--canvas)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                        {step.chapter}
                      </span>
                      <StatusPill
                        token={step.done ? "MATCHED" : "NEEDS_CONFIRMATION"}
                        label={step.done ? "Done" : "Next"}
                      />
                    </div>
                    <p className="text-xs font-semibold text-[var(--ink)]">
                      {step.title}
                    </p>
                    <p className="text-[11px] text-[var(--ink-secondary)] leading-relaxed">
                      {step.description}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[var(--accent)]">
                    {step.done ? "Review →" : `${step.ctaLabel} →`}
                  </span>
                </Link>
              ))}
            </div>
          </Card>
        </section>
      ) : null}

      {/* 3-Column Daily Snapshot */}
      <section aria-label="Daily workspace summary" className="grid gap-4 lg:grid-cols-3">
        {/* 1. Urgent & Upcoming Deadlines */}
        <Card className="p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Deadlines
            </h2>
            <Link
              href="/pipeline?view=deadlines"
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Timeline →
            </Link>
          </div>
          {deadlines.length === 0 ? (
            <p className="py-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
              No saved deadlines within 30 days. Save roles in Discover to track closing dates here.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {deadlines.map((dl) => (
                <li key={dl.id} className="py-2.5 first:pt-0 last:pb-0">
                  <Link
                    href={`/pipeline?open=${encodeURIComponent(dl.id)}`}
                    className="flex items-center justify-between gap-2 group"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[var(--ink)] group-hover:text-[var(--accent)]">
                        {dl.title}
                      </p>
                      <p className="truncate text-[11px] text-[var(--ink-secondary)]">
                        {dl.organization}
                      </p>
                    </div>
                    <StatusPill
                      token={dl.urgency === "urgent" || dl.urgency === "overdue" ? "CLOSING_SOON" : "MATCHED"}
                      mono
                      label={dl.daysLeft !== null ? `${dl.daysLeft}d` : dl.deadline}
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* 2. Top Eligible Matches */}
        <Card className="p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Top matches
            </h2>
            <Link
              href="/dashboard"
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              All matches →
            </Link>
          </div>
          {topMatches.length === 0 ? (
            <p className="py-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
              No verified matches yet. Open Discover and click <strong className="text-[var(--ink)]">Find jobs for me</strong>.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {topMatches.map((m) => (
                <li key={m.opportunityId} className="py-2.5 first:pt-0 last:pb-0">
                  <Link
                    href={`/dashboard?sel=${encodeURIComponent(m.opportunityId)}`}
                    className="flex items-center justify-between gap-2 group"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[var(--ink)] group-hover:text-[var(--accent)]">
                        {m.title}
                      </p>
                      <p className="truncate text-[11px] text-[var(--ink-secondary)]">
                        {m.organization} · {m.sourceName}
                      </p>
                    </div>
                    <Badge mono>{Math.round(m.fitScore * 100)}%</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* 3. Pipeline & Profile Pulse */}
        <Card className="p-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Application pulse
            </h2>
            <Link
              href="/pipeline"
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Pipeline →
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] p-3">
              <p className="tabular-mono text-lg font-semibold text-[var(--ink)]">
                {pipelineCounts.discovered}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">Saved</p>
            </div>
            <div className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] p-3">
              <p className="tabular-mono text-lg font-semibold text-[var(--ink)]">
                {pipelineCounts.ready}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">Ready</p>
            </div>
            <div className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] p-3">
              <p className="tabular-mono text-lg font-semibold text-[var(--ink)]">
                {pipelineCounts.submitted}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">Submitted</p>
            </div>
            <div className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] p-3">
              <p className="tabular-mono text-lg font-semibold text-[var(--ink)]">
                {readinessPercent}%
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">Profile ready</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border)] text-xs">
            <Link
              href="/chat"
              className="font-medium text-[var(--accent)] hover:underline"
            >
              Ask AI Advisor →
            </Link>
            <span aria-hidden="true" className="text-[var(--ink-muted)]">·</span>
            <Link
              href="/profile"
              className="font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]"
            >
              Update profile
            </Link>
          </div>
        </Card>
      </section>
    </div>
  );
}
