"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { StatusPill } from "@/components/ui/status-pill";
import {
  SCATTER_FRAGMENTS,
  SORTED_OPPORTUNITY_ROWS,
  computeScrollProgress,
} from "@/lib/home-demo-data";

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

export function ScatterToList() {
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    readReducedMotion,
    () => false
  );

  const stageRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion) return;

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = el.offsetHeight - window.innerHeight;
      const next = computeScrollProgress(-rect.top, scrollable);
      setProgress(next);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [prefersReducedMotion]);

  if (prefersReducedMotion) {
    return (
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Static small scattered illustration */}
        <div
          aria-hidden="true"
          className="lg:col-span-5 rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] p-4 space-y-2"
        >
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
            Before · 14 scattered fragments
          </p>
          <div className="grid grid-cols-2 gap-2">
            {SCATTER_FRAGMENTS.slice(0, 6).map((frag) => (
              <div
                key={frag.id}
                className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-2 text-[11px] text-[var(--ink-secondary)]"
              >
                <span className="block font-mono text-[10px] text-[var(--ink-muted)]">
                  {frag.source}
                </span>
                <span className="line-clamp-1">{frag.snippet}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Final clean list */}
        <div className="lg:col-span-7 space-y-3">
          <div className="rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface)] divide-y divide-[var(--border)]">
            {SORTED_OPPORTUNITY_ROWS.map((row) => (
              <div
                key={row.id}
                className="p-3.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                    {row.source} · {row.deadline}
                  </span>
                  <p className="text-sm font-semibold text-[var(--ink)]">
                    {row.title}
                  </p>
                  <p className="text-xs text-[var(--ink-muted)]">
                    {row.organization}
                  </p>
                </div>
                <StatusPill token={row.status} label={row.statusLabel} />
              </div>
            ))}
          </div>
          <p className="font-mono text-xs text-[var(--accent)]">
            One list. Sorted by deadline. Checked against you.
          </p>
        </div>
      </div>
    );
  }

  const listOpacity = Math.max(0, Math.min(1, (progress - 0.35) / 0.5));
  const scatterFade = Math.max(0, 1 - Math.max(0, (progress - 0.55) / 0.35));

  return (
    <div
      ref={stageRef}
      className="relative h-[140vh] lg:h-[200vh]"
      aria-label="Scattered job posts organizing into one sorted list"
    >
      <div className="sticky top-20 min-h-[420px] sm:min-h-[500px] lg:min-h-[540px] rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)]/50 overflow-hidden p-4 sm:p-6 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-3">
          <span className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
            {progress > 0.6
              ? "One list · sorted by deadline"
              : "14 fragments across 5 channels"}
          </span>
          <span className="font-mono text-[12px] tabular-nums text-[var(--ink-muted)]">
            {Math.round(progress * 100)}%
          </span>
        </div>

        <div className="relative flex-1 my-4">
          {/* 14 Seeded Fragments */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{ opacity: scatterFade }}
          >
            {SCATTER_FRAGMENTS.map((frag) => {
              const targetX = frag.targetRow !== null ? 44 : 42;
              const targetY =
                frag.targetRow !== null ? frag.targetRow * 14 + 4 : 42;
              const clampedSeedX = Math.min(frag.seedX, 48);
              const x = clampedSeedX + (targetX - clampedSeedX) * progress;
              const y = frag.seedY + (targetY - frag.seedY) * progress;
              const rot = frag.seedRotate * (1 - progress);

              return (
                <div
                  key={frag.id}
                  style={{
                    transform: `translate3d(${x}%, ${y * 3.1}px, 0) rotate(${rot}deg)`,
                  }}
                  className="absolute left-0 top-0 w-[48%] max-w-[220px] rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs will-change-transform"
                >
                  <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--accent)]">
                    {frag.source}
                  </span>
                  <span className="block truncate text-[var(--ink-secondary)]">
                    {frag.snippet}
                  </span>
                </div>
              );
            })}
          </div>

          {/* 6 Sorted Rows on the Right */}
          <div
            className="relative lg:ml-auto lg:w-[62%] h-full flex flex-col justify-center"
            style={{
              opacity: listOpacity,
              transform: `translate3d(0, ${(1 - listOpacity) * 16}px, 0)`,
            }}
          >
            <div className="rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface)] divide-y divide-[var(--border)]">
              {SORTED_OPPORTUNITY_ROWS.map((row) => (
                <div
                  key={row.id}
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--ink-muted)]">
                      <span>{row.source}</span>
                      <span>·</span>
                      <span className="tabular-nums">{row.deadline}</span>
                    </div>
                    <p className="text-sm font-semibold text-[var(--ink)] truncate">
                      {row.title}
                    </p>
                  </div>
                  <StatusPill token={row.status} label={row.statusLabel} />
                </div>
              ))}
            </div>
          </div>
        </div>

        <p
          className="font-mono text-xs text-[var(--accent)] transition-opacity duration-300"
          style={{ opacity: progress > 0.7 ? 1 : 0.4 }}
        >
          One list. Sorted by deadline. Checked against you.
        </p>
      </div>
    </div>
  );
}
