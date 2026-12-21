"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  SCATTER_FRAGMENTS,
  SORTED_OPPORTUNITY_ROWS,
  computeScrollProgress,
} from "@/lib/home-demo-data";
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

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}
function smooth(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function sourceLabel(source: string) {
  return source.charAt(0) + source.slice(1).toLowerCase();
}

interface FragTarget {
  tx: number;
  ty: number;
}

export function ScatterToList() {
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    readReducedMotion,
    () => false
  );

  const stageRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [progress, setProgress] = useState(0);
  const [targets, setTargets] = useState<FragTarget[] | null>(null);

  /* Measure row positions inside the field body (percent units) */
  useEffect(() => {
    function layout() {
      const body = bodyRef.current;
      if (!body) return;
      const bb = body.getBoundingClientRect();
      if (bb.width === 0 || bb.height === 0) return;
      const next = SCATTER_FRAGMENTS.map((frag, i) => {
        if (frag.targetRow !== null) {
          const row = rowRefs.current[frag.targetRow];
          if (!row) return { tx: 42, ty: 50 };
          const r = row.getBoundingClientRect();
          return {
            tx: ((r.left - bb.left + 10) / bb.width) * 100,
            ty: ((r.top - bb.top + r.height / 2) / bb.height) * 100,
          };
        }
        /* unmatched fragments drain to a discard pile */
        return {
          tx: 42 + ((i % 4) - 1.5) * 2.4,
          ty: 12 + Math.floor(i / 4) * 7 + (i % 3),
        };
      });
      setTargets(next);
    }
    layout();
    window.addEventListener("resize", layout);
    return () => window.removeEventListener("resize", layout);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) return;

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = el.offsetHeight - window.innerHeight;
      setProgress(computeScrollProgress(-rect.top, scrollable));
    };
    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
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

  const p = prefersReducedMotion ? 1 : progress;

  /* Phase curves — identical to the demo scrub */
  const g = smooth(0, 0.5, p);
  const o = smooth(0.5, 1, p);
  const sortedOpacity = smooth(0.55, 0.92, p);

  /* Per-fragment eased flight progress in phase 2 */
  const fragE = SCATTER_FRAGMENTS.map((frag, i) => {
    if (frag.targetRow !== null) {
      const s = i * 0.07;
      return clamp((o - s) / 0.55, 0, 1);
    }
    const s = 0.02 + (i - 6) * 0.04;
    return clamp((o - s) / 0.42, 0, 1);
  });
  const eased = fragE.map((v) => v * v * (3 - 2 * v));

  /* Row materialization driven by its fragment's arrival */
  const rowVisual = SORTED_OPPORTUNITY_ROWS.map((_, rowIdx) => {
    const fragIdx = SCATTER_FRAGMENTS.findIndex(
      (f) => f.targetRow === rowIdx
    );
    if (fragIdx === -1) return { rv: 0, flash: 0 };
    const e = eased[fragIdx];
    const rv = smooth(0.68, 0.95, e);
    return { rv, flash: rv < 1 ? (1 - rv) * 0.16 : 0 };
  });

  const tagText =
    p > 0.72
      ? "one list · sorted by deadline"
      : p > 0.5
        ? "sorting by deadline…"
        : "14 fragments across 5 channels";

  return (
    <div
      ref={stageRef}
      className="ohv-field-stage"
      aria-label="Scattered job posts organizing into one sorted list"
    >
      <div className="ohv-field-sticky">
        <div className="ohv-field">
          <div className="ohv-field-head">
            <span id="ohv-field-tag">{tagText}</span>
            <span className="ohv-field-pct">{Math.round(p * 100)}%</span>
          </div>

          <div className="ohv-field-body" ref={bodyRef}>
            <span className="ohv-zone" aria-hidden="true">
              <span>every channel · one inbox</span>
              <span>sorted by deadline</span>
            </span>

            <svg
              className="ohv-field-flow"
              viewBox="0 0 1000 480"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M70,400 C300,400 340,170 545,170"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray="0.5 9"
                opacity="0.4"
                vectorEffect="non-scaling-stroke"
              />
              <circle cx="70" cy="400" r="4" fill="var(--accent)" opacity="0.5" />
              <circle cx="548" cy="170" r="4" fill="var(--accent)" opacity="0.5" />
              {!prefersReducedMotion && (
                <>
                  <circle r="3.5" style={{ fill: "var(--accent)", opacity: 0.85 }}>
                    <animateMotion
                      dur="9s"
                      begin="0s"
                      repeatCount="indefinite"
                      path="M70,400 C300,400 340,170 545,170"
                    />
                  </circle>
                  <circle r="3.5" style={{ fill: "var(--accent)", opacity: 0.85 }}>
                    <animateMotion
                      dur="9s"
                      begin="-4s"
                      repeatCount="indefinite"
                      path="M70,400 C300,400 340,170 545,170"
                    />
                  </circle>
                </>
              )}
            </svg>

            <div id="ohv-frag-layer">
              {SCATTER_FRAGMENTS.map((frag, i) => {
                /* Phase 1 target: tidy inbox grid on the left */
                const mx = 5 + (i % 4) * 8;
                const my = 9 + Math.floor(i / 4) * 22;
                const matched = frag.targetRow !== null;
                const e = eased[i];
                const target = targets?.[i];

                let left: number;
                let top: number;
                let rotate: number;
                let opacity: number;

                if (p <= 0.5) {
                  const gg = g;
                  left = frag.seedX + (mx - frag.seedX) * gg;
                  top = frag.seedY + (my - frag.seedY) * gg;
                  rotate = frag.seedRotate * (1 - gg);
                  opacity = 1;
                } else {
                  const tx = target?.tx ?? 42;
                  const ty = target?.ty ?? 50;
                  left = mx + (tx - mx) * e;
                  top = my + (ty - my) * e;
                  rotate = 0;
                  opacity = matched
                    ? 1 - smooth(0.78, 0.93, e)
                    : 1 - smooth(0.08, 0.5, e);
                }

                return (
                  <div
                    key={frag.id}
                    className="ohv-frag"
                    style={{
                      left: `${left}%`,
                      top: `${top}%`,
                      transform: `rotate(${rotate}deg)`,
                      opacity,
                    }}
                  >
                    <span className="f-src">{sourceLabel(frag.source)}</span>
                    <span className="f-snip">{frag.snippet}</span>
                  </div>
                );
              })}
            </div>

            <div
              className="ohv-sorted"
              style={{
                opacity: sortedOpacity,
                transform: `translate3d(0, ${(1 - sortedOpacity) * 16}px, 0)`,
              }}
            >
              <div className="ohv-lgrid">
                {SORTED_OPPORTUNITY_ROWS.map((row, rowIdx) => {
                  const { rv, flash } = rowVisual[rowIdx];
                  return (
                    <div
                      key={row.id}
                      ref={(el) => {
                        rowRefs.current[rowIdx] = el;
                      }}
                      className="ohv-lcard"
                      style={{
                        opacity: rv,
                        transform: `translateY(${(1 - rv) * 10}px)`,
                        background:
                          flash > 0
                            ? `color-mix(in srgb, var(--accent) ${flash * 100}%, transparent)`
                            : undefined,
                      }}
                    >
                      <div className="ohv-lc-top">
                        <span>
                          {sourceLabel(row.source)} ·{" "}
                          <span className="ldl">{row.deadline}</span>
                        </span>
                        <StatusPill
                          token={row.status}
                          label={row.statusLabel}
                        />
                      </div>
                      <div className="ohv-lc-t">{row.title}</div>
                      <div className="ohv-lc-o">{row.organization}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <p
            className="ohv-field-foot"
            style={{ opacity: p > 0.85 ? 1 : 0.4 }}
          >
            → One list. Sorted by deadline. Checked against you.
          </p>
        </div>
      </div>
    </div>
  );
}
