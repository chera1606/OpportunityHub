"use client";

import { Fragment, useEffect, useState, useSyncExternalStore } from "react";
import { StatusPill } from "@/components/ui/status-pill";
import {
  VERDICT_SAMPLES,
  getVerdictSample,
  type VerdictSample,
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

export function HeroVerdictDemo() {
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    readReducedMotion,
    () => false
  );

  const [selectedId, setSelectedId] = useState<VerdictSample["id"]>("job");
  const [highlightedCount, setHighlightedCount] = useState(0);
  const [taggedCount, setTaggedCount] = useState(0);
  const [showVerdict, setShowVerdict] = useState(false);
  const [focusedHighlightId, setFocusedHighlightId] = useState<string | null>(
    null
  );
  const [runKey, setRunKey] = useState(0);

  const sample = getVerdictSample(selectedId);
  const totalHighlights = sample.highlights.length;

  useEffect(() => {
    if (prefersReducedMotion) return;

    const timers: number[] = [];
    for (let i = 0; i < totalHighlights; i++) {
      const highlightAt = 700 + i * 650;
      const tagAt = highlightAt + 250;
      timers.push(
        window.setTimeout(() => setHighlightedCount(i + 1), highlightAt)
      );
      timers.push(window.setTimeout(() => setTaggedCount(i + 1), tagAt));
    }

    const lastTagAt = 700 + Math.max(0, totalHighlights - 1) * 650 + 250;
    timers.push(window.setTimeout(() => setShowVerdict(true), lastTagAt + 600));

    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [prefersReducedMotion, totalHighlights, selectedId, runKey]);

  const effectiveHighlighted = prefersReducedMotion
    ? totalHighlights
    : highlightedCount;
  const effectiveTagged = prefersReducedMotion ? totalHighlights : taggedCount;
  const effectiveVerdict = prefersReducedMotion ? true : showVerdict;

  function selectSample(id: VerdictSample["id"]) {
    setSelectedId(id);
    setFocusedHighlightId(null);
    if (!prefersReducedMotion) {
      setHighlightedCount(0);
      setTaggedCount(0);
      setShowVerdict(false);
      setRunKey((k) => k + 1);
    }
  }

  function handleReplay() {
    setFocusedHighlightId(null);
    setHighlightedCount(0);
    setTaggedCount(0);
    setShowVerdict(false);
    setRunKey((k) => k + 1);
  }

  const stampTone =
    sample.verdict.status === "MATCHED"
      ? "border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] text-[var(--status-matched-fg)]"
      : "border-[var(--status-missing-border)] bg-[var(--status-missing-bg)] text-[var(--status-missing-fg)]";

  return (
    <section aria-label="Live eligibility verdict demo" className="relative">
      <div className="space-y-4">
        {/* Segmented Sample Control */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Sample opportunity posts"
            className="inline-flex flex-wrap rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-1 gap-1"
          >
            {VERDICT_SAMPLES.map((item) => {
              const active = item.id === sample.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectSample(item.id)}
                  className={`cursor-pointer min-h-[44px] sm:min-h-[36px] rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    active
                      ? "bg-[var(--surface)] text-[var(--ink)] border border-[var(--border-strong)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink)] border border-transparent"
                  }`}
                >
                  {item.tabLabel}
                </button>
              );
            })}
          </div>

          {!prefersReducedMotion && effectiveVerdict ? (
            <button
              type="button"
              onClick={handleReplay}
              className="cursor-pointer min-h-[44px] sm:min-h-[36px] font-mono text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] underline underline-offset-4 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px] px-1"
            >
              Replay
            </button>
          ) : null}
        </div>

        {/* Tangible Annotated Paper Sheet */}
        <div className="relative rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[0_1px_3px_rgba(24,24,27,0.06)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.3)] p-5 sm:p-7">
          {/* Paper-fold corner */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 h-6 w-6 text-[var(--border-strong)]"
            viewBox="0 0 24 24"
            fill="none"
          >
            <path d="M0 0H24V24L0 0Z" fill="var(--canvas)" />
            <path
              d="M0 0V24H24"
              stroke="currentColor"
              strokeWidth="1"
              fill="var(--surface-muted)"
            />
          </svg>

          {/* Sheet Header */}
          <div className="border-b border-[var(--border)] pb-4 pr-8 flex flex-wrap items-baseline justify-between gap-2">
            <div className="space-y-1">
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                {sample.sourceLabel}
              </p>
              <h2 className="text-lg font-semibold tracking-tight text-[var(--ink)]">
                {sample.roleTitle}
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                {sample.organization}
              </p>
            </div>
            <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
              {effectiveVerdict ? "3/3 checked" : "Reading…"}
            </span>
          </div>

          {/* Two-Column Sheet Body: Left Raw Post | Right Margin Annotations */}
          <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            {/* Post Text (visible at 0ms) */}
            <div className="md:col-span-7 text-[14px] leading-[24px] text-[var(--ink-secondary)] whitespace-pre-line">
              {sample.segments.map((seg, idx) => {
                if (!seg.highlightId) {
                  return <span key={idx}>{seg.text}</span>;
                }
                const hIndex = sample.highlights.findIndex(
                  (h) => h.id === seg.highlightId
                );
                const isLit = hIndex !== -1 && effectiveHighlighted > hIndex;
                const isEmphasized = focusedHighlightId === seg.highlightId;

                return (
                  <Fragment key={idx}>
                    <mark
                      className={`oh-marker rounded-[6px] px-0.5 text-[var(--ink)] ${
                        isLit ? "oh-marker-active" : ""
                      } ${
                        isEmphasized
                          ? "ring-1 ring-[var(--accent)] font-medium"
                          : ""
                      }`}
                    >
                      {seg.text}
                    </mark>
                    {hIndex !== -1 && isLit ? (
                      <sup className="ml-0.5 font-mono text-[10px] font-semibold text-[var(--accent)] select-none">
                        [{hIndex + 1}]
                      </sup>
                    ) : null}
                  </Fragment>
                );
              })}
            </div>

            {/* Margin Notes Column */}
            <div
              className="md:col-span-5 md:border-l md:border-[var(--border)] md:pl-4 space-y-2.5"
              aria-live="polite"
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                Margin notes
              </p>
              {sample.highlights.map((item, idx) => {
                const visible = effectiveTagged > idx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setFocusedHighlightId(item.id)}
                    onMouseLeave={() => setFocusedHighlightId(null)}
                    onFocus={() => setFocusedHighlightId(item.id)}
                    onBlur={() => setFocusedHighlightId(null)}
                    className={`cursor-pointer w-full text-left rounded-[6px] border border-[var(--border)] bg-[var(--canvas)] p-2.5 transition-all duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                      visible
                        ? "opacity-100 translate-y-0"
                        : "opacity-0 translate-y-1 pointer-events-none"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-mono text-[10px] font-semibold text-[var(--ink-muted)] tabular-nums">
                        [{idx + 1}]
                      </span>
                      <StatusPill
                        token={item.status}
                        label={item.statusLabel}
                      />
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-[var(--ink)] leading-snug">
                      {item.explanation}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Final Verdict Stamp */}
          <div
            className={`mt-5 pt-4 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3 transition-all duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
              effectiveVerdict
                ? "opacity-100 translate-y-0"
                : "opacity-0 translate-y-1"
            }`}
          >
            <span
              className={`oh-stamp inline-flex items-center rounded-[6px] border px-3 py-1 font-mono text-[12px] font-semibold tracking-[0.04em] ${stampTone}`}
            >
              {sample.verdict.stamp}
            </span>
            <span className="text-xs text-[var(--ink-muted)]">
              {sample.verdict.detail}
            </span>
          </div>

          {/* Screen-reader full text summary */}
          <div className="sr-only">
            <p>
              Sample: {sample.roleTitle} from {sample.organization}. Verdict:{" "}
              {sample.verdict.stamp}. {sample.verdict.detail}
            </p>
            <ul>
              {sample.highlights.map((h) => (
                <li key={h.id}>
                  {h.statusLabel}: {h.quote} — {h.explanation}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
