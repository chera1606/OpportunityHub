"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export function EmptyOnboarding({
  profileReady,
  activeSourcesCount,
  onDiscover,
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
    <section className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-4">
      <div className="space-y-1.5 max-w-xl">
        <h2 className="font-serif-display text-2xl text-[var(--ink)]">
          No matched opportunities yet
        </h2>
        <p className="text-sm text-[var(--ink-secondary)]">
          Run a match against your profile to rank live postings and check
          eligibility requirements.
        </p>
      </div>

      {!profileReady ? (
        <p className="text-xs text-[var(--ink-muted)]">
          Tip: Add your target role and CV in{" "}
          <Link href="/profile" className="text-[var(--accent)] underline">
            Profile
          </Link>{" "}
          first for stronger matches.
        </p>
      ) : activeSourcesCount === 0 ? (
        <p className="text-xs text-[var(--ink-muted)]">
          Tip: Enable at least one feed in{" "}
          <Link href="/sources" className="text-[var(--accent)] underline">
            Job Sources
          </Link>{" "}
          to pull fresh postings.
        </p>
      ) : null}

      <div>
        <Button
          variant="primary"
          size="md"
          onClick={onDiscover}
          disabled={discovering || !profileReady}
          className="min-h-[44px] sm:min-h-[40px]"
        >
          {discovering ? "Finding jobs..." : "Find jobs for me"}
        </Button>
      </div>
    </section>
  );
}
