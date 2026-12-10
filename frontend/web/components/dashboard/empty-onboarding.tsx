"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export function EmptyOnboarding({
  profileReady,
  activeSourcesCount,
  onDiscover,
  onOpenAnalyze,
  discovering = false,
}: {
  profileReady: boolean;
  activeSourcesCount: number;
  onDiscover: () => void;
  onCollect?: () => void;
  onOpenAnalyze?: () => void;
  discovering?: boolean;
  collecting?: boolean;
}) {
  return (
    <section className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-5">
      <div className="space-y-1.5 max-w-xl">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
          {!profileReady
            ? "STEP 1 OF 3 · YOUR PROFILE"
            : activeSourcesCount === 0
              ? "STEP 2 OF 3 · SOURCES"
              : "READY TO MATCH"}
        </p>
        <h2 className="font-serif-display text-2xl text-[var(--ink)]">
          {!profileReady
            ? "Add your role and skills first"
            : activeSourcesCount === 0
              ? "Turn on at least one opportunity source"
              : "No matched opportunities yet"}
        </h2>
        <p className="text-sm text-[var(--ink-secondary)]">
          {!profileReady
            ? "Tell us your target role and a few skills (or upload your CV) so every match shows real eligibility proof."
            : activeSourcesCount === 0
              ? "Enable built-in job boards or paste a Telegram channel so OpportunityHub has live postings to check."
              : "Run a match against your profile to rank live postings and verify eligibility requirements."}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {!profileReady ? (
          <Link
            href="/profile?returnTo=/dashboard"
            className="inline-flex min-h-[44px] sm:min-h-[40px] items-center justify-center rounded-[8px] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            Finish profile first →
          </Link>
        ) : activeSourcesCount === 0 ? (
          <Link
            href="/sources"
            className="inline-flex min-h-[44px] sm:min-h-[40px] items-center justify-center rounded-[8px] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            Turn on a source →
          </Link>
        ) : (
          <Button
            variant="primary"
            size="md"
            onClick={onDiscover}
            disabled={discovering}
            className="min-h-[44px] sm:min-h-[40px]"
          >
            {discovering ? "Finding matches..." : "Find matches"}
          </Button>
        )}

        {onOpenAnalyze ? (
          <Button
            variant="secondary"
            size="md"
            onClick={onOpenAnalyze}
            className="min-h-[44px] sm:min-h-[40px]"
          >
            Analyze a job link
          </Button>
        ) : null}
      </div>
    </section>
  );
}
