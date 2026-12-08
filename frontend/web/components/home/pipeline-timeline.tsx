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

const NODES = [
  { key: "saved", label: "Saved", date: "May 12" },
  { key: "ready", label: "Ready", date: "May 14" },
  { key: "submitted", label: "Submitted", date: "May 15" },
  { key: "interview", label: "Interview", date: "Coming soon" },
];

export function PipelineTimeline() {
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    readReducedMotion,
    () => false
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const [started, setStarted] = useState(false);
  const [activeNode, setActiveNode] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setStarted(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.3 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [prefersReducedMotion]);

  useEffect(() => {
    if (prefersReducedMotion || !started) return;
    const t1 = window.setTimeout(() => setActiveNode(1), 350);
    const t2 = window.setTimeout(() => setActiveNode(2), 750);
    const t3 = window.setTimeout(() => setActiveNode(3), 1150);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [prefersReducedMotion, started]);

  const effectiveNode = prefersReducedMotion ? 3 : activeNode;
  const lineDrawn = prefersReducedMotion || started;

  return (
    <div
      ref={containerRef}
      className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface)] p-6 sm:p-8 space-y-6"
    >
      {/* Mobile Active Card */}
      <div className="md:hidden">
        <div className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--canvas)] p-3.5 space-y-1">
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--accent)]">
            {NODES[effectiveNode].label}
          </span>
          <p className="text-sm font-semibold text-[var(--ink)]">
            Junior Backend &amp; API Intern
          </p>
          <p className="text-xs text-[var(--ink-muted)]">Kora Cloud Labs</p>
        </div>
      </div>

      {/* Desktop Traveling Application Card */}
      <div className="hidden md:block relative">
        <div
          className="w-[calc((100%-72px)/4)] transition-transform duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)]"
          style={{
            transform: `translate3d(calc(${effectiveNode} * (100% + 24px)), 0, 0)`,
          }}
        >
          <div className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--canvas)] p-3 space-y-1">
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--accent)]">
              {NODES[effectiveNode].label}
            </span>
            <p className="text-xs font-semibold text-[var(--ink)]">
              Junior Backend &amp; API Intern
            </p>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Kora Cloud Labs
            </p>
          </div>
          {/* Tactile stem connecting card to line */}
          <div
            aria-hidden="true"
            className="ml-2 h-4 w-[1px] bg-[var(--accent)]"
          />
        </div>
      </div>

      {/* Horizontal Line + 4 Stops */}
      <div className="relative">
        <div
          aria-hidden="true"
          className="hidden md:block absolute top-2.5 left-0 right-0 h-[1px] bg-[var(--border)]"
        >
          <div
            className={`h-full bg-[var(--accent)] origin-left transition-transform duration-[1200ms] ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
              lineDrawn ? "scale-x-100" : "scale-x-0"
            }`}
          />
        </div>

        <ol className="relative grid grid-cols-1 md:grid-cols-4 gap-6">
          {NODES.map((node, idx) => {
            const reached = idx <= effectiveNode;
            const isInterview = node.key === "interview";

            return (
              <li key={node.key} className="space-y-2">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={`h-5 w-5 rounded-[4px] border flex items-center justify-center font-mono text-[10px] transition-colors duration-200 ${
                      reached
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-muted)]"
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className="font-mono text-xs text-[var(--ink-muted)]">
                    {node.date}
                  </span>
                </div>
                <p className="text-sm font-semibold text-[var(--ink)]">
                  {node.label}
                </p>
                {isInterview && reached ? (
                  <div className="oh-stamp inline-flex flex-wrap items-center gap-1.5 rounded-[4px] border border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)] px-2.5 py-1 font-mono text-[11px] text-[var(--status-confirm-fg)]">
                    <span>Interview invite · Thursday 10:00</span>
                    <span className="underline">Coming soon</span>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
