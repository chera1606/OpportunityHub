"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { StatusPill } from "@/components/ui/status-pill";

function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function readReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const PROFILE_CHIPS = ["Class of 2028", "Python", "FastAPI", "Remote"];

export function HowItWorksJourney() {
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    readReducedMotion,
    () => false
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setEntered(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [prefersReducedMotion]);

  const active = prefersReducedMotion || entered;

  return (
    <div ref={containerRef} className="relative">
      {/* Single Continuous Ink Line (Desktop) */}
      <div
        aria-hidden="true"
        className="hidden lg:block absolute top-6 left-0 right-0 h-[1px] bg-[var(--border)]"
      >
        <div
          className={`h-full bg-[var(--ink)] origin-left transition-transform duration-[900ms] ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
            active ? "scale-x-100" : "scale-x-0"
          }`}
        />
      </div>

      {/* Single Continuous Ink Line (Mobile Vertical) */}
      <div
        aria-hidden="true"
        className="lg:hidden absolute top-4 bottom-4 left-4 w-[1px] bg-[var(--border)]"
      >
        <div
          className={`w-full h-full bg-[var(--ink)] origin-top transition-transform duration-[900ms] ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
            active ? "scale-y-100" : "scale-y-0"
          }`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-6 items-start">
        {/* Step 01 (Cols 1-4) */}
        <div className="lg:col-span-4 pl-10 lg:pl-0 space-y-5">
          <div className="relative flex items-center gap-3">
            <span className="relative z-10 inline-flex items-center bg-[var(--canvas)] pr-3 font-mono text-4xl font-semibold tabular-nums text-[var(--ink)]">
              01
            </span>
          </div>

          <div className="space-y-2">
            <h3 className="text-xl font-semibold text-[var(--ink)]">
              Tell us about you.
            </h3>
            <p className="max-w-[38ch] text-base leading-[26px] text-[var(--ink-secondary)]">
              Add your target role, skills, graduation year and where you can
              work. Upload a CV and confirm what we find.
            </p>
          </div>

          {/* Mini UI 1: Staggered Profile Chips */}
          <div className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                Confirmed facts
              </span>
              <span className="font-mono text-[11px] text-[var(--accent)]">
                4/4
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {PROFILE_CHIPS.map((chip, idx) => (
                <span
                  key={chip}
                  style={{ transitionDelay: active ? `${idx * 90}ms` : "0ms" }}
                  className={`rounded-[4px] border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1 font-mono text-xs text-[var(--ink)] transition-all duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
                    active
                      ? "opacity-100 translate-y-0"
                      : "opacity-0 translate-y-2"
                  }`}
                >
                  {chip}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Step 02 (Cols 5-8) */}
        <div className="lg:col-span-4 pl-10 lg:pl-0 space-y-5">
          <div className="relative flex items-center gap-3">
            <span className="relative z-10 inline-flex items-center bg-[var(--canvas)] lg:px-3 font-mono text-4xl font-semibold tabular-nums text-[var(--ink)]">
              02
            </span>
          </div>

          <div className="space-y-2">
            <h3 className="text-xl font-semibold text-[var(--ink)]">
              We find and check.
            </h3>
            <p className="max-w-[38ch] text-base leading-[26px] text-[var(--ink-secondary)]">
              We read postings from your sources and compare every requirement
              with your profile.
            </p>
          </div>

          {/* Mini UI 2: Sequential Requirement Checks */}
          <div className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface)] divide-y divide-[var(--border)] text-xs">
            {[
              {
                label: "Graduating 2027–2028",
                token: "MATCHED" as const,
                statusLabel: "Matched",
                delay: 180,
              },
              {
                label: "Work authorization",
                token: "NEEDS_CONFIRMATION" as const,
                statusLabel: "Confirm",
                delay: 320,
              },
              {
                label: "Docker (bonus)",
                token: "MISSING" as const,
                statusLabel: "Missing",
                delay: 460,
              },
            ].map((row) => (
              <div
                key={row.label}
                style={{ transitionDelay: active ? `${row.delay}ms` : "0ms" }}
                className={`px-3.5 py-2.5 flex items-center justify-between gap-2 transition-all duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
                  active
                    ? "opacity-100 translate-x-0"
                    : "opacity-0 -translate-x-2"
                }`}
              >
                <span className="text-[var(--ink-secondary)]">{row.label}</span>
                <StatusPill token={row.token} label={row.statusLabel} />
              </div>
            ))}
          </div>
        </div>

        {/* Step 03 (Cols 9-12) */}
        <div className="lg:col-span-4 pl-10 lg:pl-0 space-y-5">
          <div className="relative flex items-center gap-3">
            <span className="relative z-10 inline-flex items-center bg-[var(--canvas)] lg:px-3 font-mono text-4xl font-semibold tabular-nums text-[var(--accent)]">
              03
            </span>
          </div>

          <div className="space-y-2">
            <h3 className="text-xl font-semibold text-[var(--ink)]">
              You apply with confidence.
            </h3>
            <p className="max-w-[38ch] text-base leading-[26px] text-[var(--ink-secondary)]">
              See what matches, what is missing and what we need you to confirm,
              then prepare your application.
            </p>
          </div>

          {/* Mini UI 3: Sliding Deadline Row */}
          <div className="overflow-hidden rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface)] p-4">
            <div
              style={{ transitionDelay: active ? "520ms" : "0ms" }}
              className={`space-y-2.5 transition-all duration-400 ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
                active
                  ? "opacity-100 translate-x-0"
                  : "opacity-0 translate-x-4"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                  Ready in pipeline
                </span>
                <StatusPill token="CLOSING_SOON" label="Closes in 6d" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--ink)]">
                  Junior Backend &amp; API Intern
                </p>
                <p className="text-xs text-[var(--ink-muted)]">
                  Kora Cloud Labs · 2/2 drafts grounded
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
