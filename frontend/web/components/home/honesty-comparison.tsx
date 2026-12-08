"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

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

export function HonestyComparison() {
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    readReducedMotion,
    () => false
  );
  const sectionRef = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion) return;
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true);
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

  const active = prefersReducedMotion || revealed;

  return (
    <div
      ref={sectionRef}
      className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch"
    >
      {/* Left Panel: Editor's Redline */}
      <div className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface)] p-6 flex flex-col justify-between gap-6">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
            <span className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              A generic AI letter
            </span>
            <span className="oh-stamp rounded-[4px] border border-[var(--status-missing-border)] bg-[var(--status-missing-bg)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--status-missing-fg)]">
              Not in your profile
            </span>
          </div>

          <div className="grid grid-rows-2 gap-6">
            {/* Row 1 */}
            <div className="space-y-2 border-l-2 border-[var(--status-missing-border)] pl-3">
              <p className="text-base leading-[26px] text-[var(--ink-secondary)]">
                “I have{" "}
                <span className="relative inline text-[var(--status-missing-fg)]">
                  4 years of production Kubernetes leadership
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 right-0 top-1/2 h-[2px] bg-[var(--status-missing-fg)] origin-left transition-transform duration-[350ms] ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
                      active ? "scale-x-100" : "scale-x-0"
                    }`}
                  />
                </span>{" "}
                from prior enterprise teams.”
              </p>
              <span className="inline-block font-mono text-[11px] text-[var(--status-missing-fg)]">
                Editor note: No Kubernetes role on CV
              </span>
            </div>

            {/* Row 2 */}
            <div className="space-y-2 border-l-2 border-[var(--status-missing-border)] pl-3">
              <p className="text-base leading-[26px] text-[var(--ink-secondary)]">
                “I{" "}
                <span className="relative inline text-[var(--status-missing-fg)]">
                  scaled microservices to 10M active users
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 right-0 top-1/2 h-[2px] bg-[var(--status-missing-fg)] origin-left transition-transform duration-[350ms] delay-100 ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
                      active ? "scale-x-100" : "scale-x-0"
                    }`}
                  />
                </span>{" "}
                and mentored engineers.”
              </p>
              <span className="inline-block font-mono text-[11px] text-[var(--status-missing-fg)]">
                Editor note: Invented metric
              </span>
            </div>
          </div>
        </div>

        <p className="font-mono text-xs text-[var(--ink-muted)] border-t border-[var(--border)] pt-3">
          Fabricated claims break down in the first interview.
        </p>
      </div>

      {/* Right Panel: OpportunityHub Aligned Grounded Draft */}
      <div className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface)] p-6 flex flex-col justify-between gap-6">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
            <span className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)] font-semibold">
              OpportunityHub
            </span>
            <span className="rounded-[4px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--status-matched-fg)]">
              Confirmed only
            </span>
          </div>

          <div className="grid grid-rows-2 gap-6">
            {/* Row 1 */}
            <div className="space-y-2 border-l-2 border-[var(--status-matched-border)] pl-3">
              <p className="text-base leading-[26px] text-[var(--ink)]">
                “For my capstone, I built a FastAPI service that parses job
                posts and checks deadlines.”
              </p>
              <span
                className={`inline-block rounded-[4px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2 py-0.5 font-mono text-[11px] text-[var(--status-matched-fg)] transition-opacity duration-300 ${
                  active ? "opacity-100" : "opacity-0"
                }`}
              >
                Evidence: Capstone project
              </span>
            </div>

            {/* Row 2 */}
            <div className="space-y-2 border-l-2 border-[var(--status-confirm-border)] pl-3">
              <p className="text-base leading-[26px] text-[var(--ink)]">
                “I have not used Docker in production yet, and I am ready to
                learn it during onboarding.”
              </p>
              <span
                style={{ transitionDelay: active ? "80ms" : "0ms" }}
                className={`inline-block rounded-[4px] border border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)] px-2 py-0.5 font-mono text-[11px] text-[var(--status-confirm-fg)] transition-opacity duration-300 ${
                  active ? "opacity-100" : "opacity-0"
                }`}
              >
                Evidence: Skills checklist (bonus item)
              </span>
            </div>
          </div>
        </div>

        <p className="font-mono text-xs text-[var(--ink-muted)] border-t border-[var(--border)] pt-3">
          Every line points back to what you told us and confirmed.
        </p>
      </div>
    </div>
  );
}
