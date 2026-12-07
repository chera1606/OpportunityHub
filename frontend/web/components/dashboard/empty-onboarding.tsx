"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";

export function EmptyOnboarding({
  profileReady,
  activeSourcesCount,
  onDiscover,
  onCollect,
  onOpenAnalyze,
  discovering = false,
  collecting = false,
}: {
  profileReady: boolean;
  activeSourcesCount: number;
  onDiscover: () => void;
  onCollect?: () => void;
  onOpenAnalyze: () => void;
  discovering?: boolean;
  collecting?: boolean;
}) {
  return (
    <section className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
          Discovery Launchpad
        </p>
        <h2 className="font-serif-display text-2xl text-[var(--ink)]">
          Ready to surface your strongest matches
        </h2>
        <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
          OpportunityHub ranks live postings against your verified profile, skills, and deadlines — zero guesswork.
        </p>
      </div>

      <ol className="grid gap-3 sm:grid-cols-3">
        <li className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="tabular-mono text-[11px] font-semibold text-[var(--ink-muted)]">
              STEP 1
            </span>
            <StatusPill
              token={profileReady ? "MATCHED" : "NEEDS_CONFIRMATION"}
              label={profileReady ? "Ready" : "Incomplete"}
            />
          </div>
          <p className="text-xs font-semibold text-[var(--ink)]">
            Your profile &amp; CV
          </p>
          <p className="text-xs text-[var(--ink-secondary)]">
            Graduation year, skills, and region preferences guide every score.
          </p>
          <Link
            href="/profile"
            className="inline-block text-xs font-medium text-[var(--accent)] underline underline-offset-2"
          >
            Review profile →
          </Link>
        </li>

        <li className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="tabular-mono text-[11px] font-semibold text-[var(--ink-muted)]">
              STEP 2
            </span>
            <StatusPill
              token={activeSourcesCount > 0 ? "MATCHED" : "NEEDS_CONFIRMATION"}
              label={`${activeSourcesCount} active`}
            />
          </div>
          <p className="text-xs font-semibold text-[var(--ink)]">
            Live job feeds
          </p>
          <p className="text-xs text-[var(--ink-secondary)]">
            Pull fresh opportunities from built-in boards and your Telegram or
            RSS links.
          </p>
          <Link
            href="/sources"
            className="inline-block text-xs font-medium text-[var(--accent)] underline underline-offset-2"
          >
            Manage sources →
          </Link>
        </li>

        <li className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="tabular-mono text-[11px] font-semibold text-[var(--ink-muted)]">
              STEP 3
            </span>
            <StatusPill token="COMMUNITY" label="Instant check" />
          </div>
          <p className="text-xs font-semibold text-[var(--ink)]">
            Match or paste a link
          </p>
          <p className="text-xs text-[var(--ink-secondary)]">
            Run matching on indexed jobs or paste any job URL / post text.
          </p>
        </li>
      </ol>

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <Button
          variant="primary"
          disabled={!profileReady || discovering}
          onClick={onDiscover}
          className="min-h-[44px] sm:min-h-[38px]"
        >
          {discovering ? "Finding matches..." : "Find my matches"}
        </Button>
        {onCollect ? (
          <Button
            variant="secondary"
            disabled={!profileReady || collecting || activeSourcesCount === 0}
            onClick={onCollect}
            className="min-h-[44px] sm:min-h-[38px]"
          >
            {collecting ? "Syncing..." : "Sync live feeds first"}
          </Button>
        ) : null}
        <Button
          variant="ghost"
          onClick={onOpenAnalyze}
          className="min-h-[44px] sm:min-h-[38px]"
        >
          Check a link / post →
        </Button>
      </div>
    </section>
  );
}
