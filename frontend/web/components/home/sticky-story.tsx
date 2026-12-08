"use client";

import { useEffect, useRef, useState } from "react";
import { StatusPill } from "@/components/ui/status-pill";
import { STORY_BEATS, type StoryBeat } from "@/lib/home-demo-data";

function BeatVisualContent({ beatId }: { beatId: string }) {
  switch (beatId) {
    case "honest-answer":
      return (
        <div className="space-y-2.5">
          {[
            {
              quote: "“Graduating in 2027 or 2028”",
              note: "Class of 2028 verified in your profile.",
              token: "MATCHED" as const,
              label: "Matched",
            },
            {
              quote: "“Valid work authorization in your country”",
              note: "Confirm your eligibility before applying.",
              token: "NEEDS_CONFIRMATION" as const,
              label: "Needs your confirmation",
            },
            {
              quote: "“Docker and container orchestration”",
              note: "Not in your profile (listed as bonus).",
              token: "MISSING" as const,
              label: "Missing",
            },
          ].map((row) => (
            <div
              key={row.quote}
              className="rounded-[4px] border border-[var(--border)] bg-[var(--canvas)] p-3 space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                  {row.quote}
                </span>
                <StatusPill token={row.token} label={row.label} />
              </div>
              <p className="text-xs text-[var(--ink-secondary)]">{row.note}</p>
            </div>
          ))}
        </div>
      );

    case "hidden-traps":
      return (
        <div className="space-y-2.5">
          <div className="rounded-[4px] border border-[var(--status-missing-border)] bg-[var(--status-missing-bg)]/50 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[var(--ink)]">
                Entry-Level Platform Engineer
              </span>
              <StatusPill token="MISSING" label="Hidden" />
            </div>
            <p className="text-xs text-[var(--status-missing-fg)]">
              Reason: Requires 5+ years Go experience and US work authorization.
            </p>
          </div>
          <div className="rounded-[4px] border border-[var(--status-missing-border)] bg-[var(--status-missing-bg)]/50 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[var(--ink)]">
                Graduate Cloud Associate
              </span>
              <StatusPill token="MISSING" label="Hidden" />
            </div>
            <p className="text-xs text-[var(--status-missing-fg)]">
              Reason: Restricted to EU residents only.
            </p>
          </div>
          <div className="rounded-[4px] border border-[var(--border)] bg-[var(--canvas)] px-3.5 py-2.5 flex items-center justify-between gap-3">
            <span className="text-xs text-[var(--ink-secondary)]">
              Hidden jobs stay accessible anytime.
            </span>
            <span className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--ink)]">
              View hidden (2)
            </span>
          </div>
        </div>
      );

    case "real-work":
      return (
        <div className="space-y-2.5">
          <div className="rounded-[4px] border border-[var(--border)] bg-[var(--canvas)] p-3.5 space-y-2">
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink)]">
              “In my third-year capstone, I built a FastAPI and SQLite service
              that parses structured announcements and checks deadlines.”
            </p>
            <span className="inline-block rounded-[4px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2 py-0.5 font-mono text-[11px] text-[var(--status-matched-fg)]">
              Evidence: Capstone Project (Confirmed)
            </span>
          </div>
          <div className="rounded-[4px] border border-[var(--border)] bg-[var(--canvas)] p-3.5 space-y-2">
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink)]">
              “I have not used Docker in production yet, and I am ready to pick
              it up during onboarding.”
            </p>
            <span className="inline-block rounded-[4px] border border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)] px-2 py-0.5 font-mono text-[11px] text-[var(--status-confirm-fg)]">
              Honest gap: Listed as nice-to-have
            </span>
          </div>
        </div>
      );

    case "one-place":
      return (
        <div className="space-y-2.5">
          {[
            {
              stage: "Saved",
              role: "East Africa STEM Fellowship",
              meta: "19d left",
              token: "MATCHED" as const,
            },
            {
              stage: "Ready",
              role: "Junior Backend & API Intern",
              meta: "6d left",
              token: "CLOSING_SOON" as const,
            },
            {
              stage: "Submitted",
              role: "Open Source Residency",
              meta: "Sent May 9",
              token: "OFFICIAL" as const,
            },
          ].map((row) => (
            <div
              key={row.role}
              className="rounded-[4px] border border-[var(--border)] bg-[var(--canvas)] p-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                  {row.stage} · {row.meta}
                </span>
                <p className="text-sm font-semibold text-[var(--ink)] truncate">
                  {row.role}
                </p>
              </div>
              <StatusPill token={row.token} label={row.stage} />
            </div>
          ))}
          <div className="rounded-[4px] border border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)]/50 px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--ink-secondary)]">
              Email reply tracking
            </span>
            <span className="font-mono text-[11px] font-semibold text-[var(--status-confirm-fg)]">
              Coming soon
            </span>
          </div>
        </div>
      );

    default:
      return (
        <div className="space-y-2.5">
          <div className="rounded-[4px] border border-[var(--border)] bg-[var(--canvas)] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                @OpportunityHubBot
              </span>
              <span className="rounded-[4px] border border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--status-confirm-fg)]">
                Coming soon
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              Forward any channel post in Telegram to get a 3-line verdict and
              deadline alert right in chat.
            </p>
          </div>
          <div className="rounded-[4px] border border-[var(--border)] bg-[var(--canvas)] p-3.5 space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--accent)]">
              Available today
            </span>
            <p className="text-xs text-[var(--ink-secondary)]">
              Paste any Telegram post or link into Discover for the same
              sentence-level check.
            </p>
          </div>
        </div>
      );
  }
}

function PinnedProductFrame({ beat }: { beat: StoryBeat }) {
  return (
    <div className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[0_1px_3px_rgba(24,24,27,0.06)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.3)] p-5 sm:p-6 lg:min-h-[470px] flex flex-col justify-between gap-4">
      {/* Shared-element persistent header */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              {beat.letter} · {beat.panelTitle}
            </p>
            <p className="text-sm font-semibold text-[var(--ink)] truncate">
              Junior Backend &amp; API Intern · Kora Cloud Labs
            </p>
          </div>
          {beat.comingSoon ? (
            <span className="rounded-[4px] border border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--status-confirm-fg)] shrink-0">
              Coming soon
            </span>
          ) : (
            <span className="rounded-[4px] border border-[var(--border)] bg-[var(--canvas)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-muted)] shrink-0">
              Live in workspace
            </span>
          )}
        </div>

        {/* Cross-fading content body keyed by beat.id */}
        <div
          key={beat.id}
          className="transition-opacity duration-200 ease-[cubic-bezier(0.2,0.7,0.2,1)]"
        >
          <BeatVisualContent beatId={beat.id} />
        </div>
      </div>

      {/* Persistent footer */}
      <div className="border-t border-[var(--border)] pt-3 flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--ink-muted)]">
        <span>Field note {beat.letter} of E</span>
        <span>You stay in control</span>
      </div>
    </div>
  );
}

export function StickyStory() {
  const [activeIndex, setActiveIndex] = useState(0);
  const beatRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-beat-index"));
            if (!Number.isNaN(idx)) setActiveIndex(idx);
          }
        }
      },
      { rootMargin: "-35% 0px -45% 0px", threshold: 0.1 }
    );

    for (const el of beatRefs.current) {
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  const activeBeat = STORY_BEATS[activeIndex] ?? STORY_BEATS[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Columns 1-5: 5 Beats */}
      <div className="lg:col-span-5 space-y-8 lg:space-y-0">
        {STORY_BEATS.map((beat, idx) => {
          const isActive = idx === activeIndex;
          const isReached = idx <= activeIndex;

          return (
            <div
              key={beat.id}
              ref={(el) => {
                beatRefs.current[idx] = el;
              }}
              data-beat-index={idx}
              className="lg:min-h-[80vh] flex gap-4 items-start lg:py-8"
            >
              {/* Thin Progress Rail */}
              <div
                aria-hidden="true"
                className="hidden lg:flex flex-col items-center pt-1.5 self-stretch"
              >
                <span
                  className={`font-mono text-xs font-semibold transition-colors duration-200 ${
                    isActive ? "text-[var(--accent)]" : "text-[var(--ink-muted)]"
                  }`}
                >
                  {beat.letter}
                </span>
                <div className="mt-2 w-[2px] flex-1 bg-[var(--border)] overflow-hidden">
                  <div
                    className={`w-full h-full bg-[var(--accent)] origin-top transition-transform duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
                      isReached ? "scale-y-100" : "scale-y-0"
                    }`}
                  />
                </div>
              </div>

              <div className="flex-1 space-y-4">
                <button
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`cursor-pointer w-full text-left space-y-2 transition-opacity duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px] ${
                    isActive
                      ? "opacity-100"
                      : "lg:opacity-45 lg:hover:opacity-80"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="lg:hidden font-mono text-xs font-semibold text-[var(--accent)]">
                      {beat.letter}
                    </span>
                    {beat.comingSoon ? (
                      <span className="rounded-[4px] border border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--status-confirm-fg)]">
                        Coming soon
                      </span>
                    ) : null}
                  </div>
                  <h3 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--ink)]">
                    {beat.title}
                  </h3>
                  <p className="max-w-[62ch] text-base leading-[26px] md:text-[18px] md:leading-[28px] text-[var(--ink-secondary)]">
                    {beat.body}
                  </p>
                </button>

                {/* Mobile Inline Visual */}
                <div className="lg:hidden">
                  <PinnedProductFrame beat={beat} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Right Columns 7-12: Pinned Consistent Product Frame */}
      <div className="hidden lg:block lg:col-start-7 lg:col-span-6 lg:sticky lg:top-[112px]">
        <PinnedProductFrame beat={activeBeat} />
      </div>
    </div>
  );
}
