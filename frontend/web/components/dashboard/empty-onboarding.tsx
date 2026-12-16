"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export function EmptyOnboarding({
  profileReady,
  onDiscover,
  onPreviewSamples,
  discovering = false,
}: {
  profileReady: boolean;
  onDiscover: () => void;
  onCollect?: () => void;
  onOpenAnalyze?: () => void;
  onPreviewSamples?: () => void;
  discovering?: boolean;
  collecting?: boolean;
}) {
  const headline = profileReady
    ? "Ready to find your matching jobs"
    : "First, tell us what jobs you want";

  const description = profileReady
    ? "We'll check job boards and scholarships against your profile and show you which ones you qualify for, with the exact sentence as proof."
    : "Upload your CV or add your target role and skills. Then we'll scan for jobs and scholarships you actually qualify for.";

  return (
    <section className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-8 sm:p-10 text-center space-y-4">
      <div className="mx-auto max-w-lg space-y-2">
        <h2 className="font-serif-display text-2xl sm:text-3xl leading-tight tracking-tight text-[var(--ink)] text-balance">
          {headline}
        </h2>
        <p className="text-sm leading-relaxed text-[var(--ink-secondary)] text-pretty">
          {description}
        </p>
      </div>

      <div className="pt-1 flex flex-col items-center gap-3">
        {!profileReady ? (
          <Link
            href="/profile?returnTo=/dashboard"
            className="inline-flex min-h-[44px] sm:min-h-[40px] items-center justify-center rounded-[8px] bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            Set up my profile →
          </Link>
        ) : (
          <Button
            variant="primary"
            size="md"
            onClick={onDiscover}
            disabled={discovering}
            className="min-h-[44px] sm:min-h-[40px] px-6"
          >
            {discovering ? "Finding matching jobs..." : "Find matching jobs"}
          </Button>
        )}

        {onPreviewSamples ? (
          <button
            type="button"
            onClick={onPreviewSamples}
            className="min-h-[36px] text-xs text-[var(--ink-muted)] underline underline-offset-2 hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px] px-2"
          >
            Or preview example jobs first
          </button>
        ) : null}
      </div>
    </section>
  );
}
