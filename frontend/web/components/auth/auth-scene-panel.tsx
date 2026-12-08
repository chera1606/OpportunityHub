"use client";

import {
  Fragment,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import {
  LOGIN_SCENE_HIGHLIGHTS,
  LOGIN_SCENE_POST,
  SCENE_TIMINGS,
  buildSignupCardState,
  getNoteDelayMs,
  getStampDelayMs,
} from "@/lib/auth/auth-scene-data";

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

function SheetFoldCorner() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute top-0 right-0 h-5 w-5 text-[#cbc5b9]"
      viewBox="0 0 20 20"
      fill="none"
    >
      <path d="M0 0H20V20L0 0Z" fill="#0f4223" fillOpacity="0.15" />
      <path
        d="M0 0V20H20"
        stroke="currentColor"
        strokeWidth="1"
        fill="#f3f0ea"
      />
    </svg>
  );
}

function noteToneClass(
  status: "MATCHED" | "NEEDS_CONFIRMATION" | "MISSING"
): string {
  switch (status) {
    case "MATCHED":
      return "border-[#b8dfc4] bg-[#ecf7f0] text-[#166534]";
    case "NEEDS_CONFIRMATION":
      return "border-[#f3d796] bg-[#fef8e7] text-[#8a5000]";
    case "MISSING":
      return "border-[#f3c4c4] bg-[#fdf1f1] text-[#991b1b]";
  }
}

export function AuthScenePanel({
  mode,
  name,
  targetRole,
  graduationYear,
}: {
  mode: "login" | "register";
  name: string;
  targetRole: string;
  graduationYear: string;
}) {
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    readReducedMotion,
    () => false
  );

  // Login scene timeline state
  const [highlightedCount, setHighlightedCount] = useState(0);
  const [notedCount, setNotedCount] = useState(0);
  const [stampLanded, setStampLanded] = useState(false);
  const [runKey, setRunKey] = useState(0);

  // Debounced read-only sign-up card inputs (never blocks typing)
  const [debouncedInputs, setDebouncedInputs] = useState({
    name,
    targetRole,
    graduationYear,
  });

  useEffect(() => {
    if (mode !== "register") return;
    const t = window.setTimeout(() => {
      setDebouncedInputs({ name, targetRole, graduationYear });
    }, SCENE_TIMINGS.signupDebounceMs);
    return () => window.clearTimeout(t);
  }, [mode, name, targetRole, graduationYear]);

  // Login animation sequence: starts after document.fonts.ready (1s fallback) & visible tab
  useEffect(() => {
    if (prefersReducedMotion || mode !== "login") return;

    let cancelled = false;
    const timers: number[] = [];

    const startSequence = () => {
      if (cancelled) return;
      SCENE_TIMINGS.highlightDelaysMs.forEach((delay, idx) => {
        timers.push(
          window.setTimeout(() => {
            if (!cancelled) setHighlightedCount(idx + 1);
          }, delay)
        );
        timers.push(
          window.setTimeout(() => {
            if (!cancelled) setNotedCount(idx + 1);
          }, getNoteDelayMs(idx))
        );
      });

      timers.push(
        window.setTimeout(() => {
          if (!cancelled) setStampLanded(true);
        }, getStampDelayMs())
      );
    };

    const waitForFontsThenStart = () => {
      if (typeof document === "undefined") return;
      let started = false;
      const runOnce = () => {
        if (started || cancelled) return;
        started = true;
        startSequence();
      };

      const fallback = window.setTimeout(runOnce, SCENE_TIMINGS.fontsFallbackMs);
      timers.push(fallback);

      if (document.fonts?.ready) {
        document.fonts.ready.then(runOnce).catch(runOnce);
      } else {
        runOnce();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        document.removeEventListener("visibilitychange", onVisibility);
        waitForFontsThenStart();
      }
    };

    if (
      typeof document !== "undefined" &&
      document.visibilityState === "hidden"
    ) {
      document.addEventListener("visibilitychange", onVisibility);
    } else {
      waitForFontsThenStart();
    }

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      for (const id of timers) window.clearTimeout(id);
    };
  }, [prefersReducedMotion, mode, runKey]);

  function handleReplay() {
    setHighlightedCount(0);
    setNotedCount(0);
    setStampLanded(false);
    setRunKey((k) => k + 1);
  }

  if (mode === "register") {
    const card = buildSignupCardState(
      debouncedInputs.name,
      debouncedInputs.targetRole,
      debouncedInputs.graduationYear
    );

    return (
      <div className="relative w-full flex flex-col items-center">
        <div className="sr-only">
          Profile card preview showing candidate name, target role, and
          graduation year.
        </div>

        <div
          aria-hidden="true"
          className="relative w-full max-w-[380px] xl:max-w-[440px]"
        >
          <div
            className="absolute inset-0 translate-x-3 translate-y-2 rotate-[2deg] rounded-[4px] border border-[#cbc5b9] bg-[#f3f0ea]"
            style={{ opacity: 0.92 }}
          />

          <div className="relative -rotate-[1.5deg] rounded-[4px] border border-[#cbc5b9] bg-[#ffffff] text-[#18181b] shadow-[0_2px_8px_rgba(0,0,0,0.18)] p-5 xl:p-6 space-y-4">
            <SheetFoldCorner />

            <div className="flex items-center justify-between gap-2 border-b border-[#e4e0d8] pb-3 pr-6">
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#595962]">
                Profile Card
              </span>
              <span className="font-mono text-[11px] text-[#166534]">
                Draft
              </span>
            </div>

            <div className="space-y-3">
              <div className="rounded-[4px] border border-[#e4e0d8] bg-[#faf8f5] px-3 py-2.5">
                <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[#595962]">
                  01 · Candidate
                </span>
                {card.candidate ? (
                  <p className="mt-1 text-sm font-semibold text-[#18181b]">
                    {card.candidate}
                  </p>
                ) : (
                  <div className="mt-2 h-2.5 w-36 rounded-[2px] bg-[#e4e0d8]" />
                )}
              </div>

              <div className="rounded-[4px] border border-[#e4e0d8] bg-[#faf8f5] px-3 py-2.5">
                <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[#595962]">
                  02 · Target role
                </span>
                {card.targetRole ? (
                  <p className="mt-1 text-sm font-medium text-[#18181b]">
                    {card.targetRole}
                  </p>
                ) : (
                  <div className="mt-2 h-2.5 w-44 rounded-[2px] bg-[#e4e0d8]" />
                )}
              </div>

              <div className="rounded-[4px] border border-[#e4e0d8] bg-[#faf8f5] px-3 py-2.5">
                <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[#595962]">
                  03 · Graduation year
                </span>
                {card.graduationYear ? (
                  <p className="mt-1 font-mono text-xs font-semibold text-[#18181b] tabular-nums">
                    Class of {card.graduationYear}
                  </p>
                ) : (
                  <div className="mt-2 h-2.5 w-24 rounded-[2px] bg-[#e4e0d8]" />
                )}
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between gap-2 border-t border-[#e4e0d8]">
              <span className="font-mono text-[10px] text-[#595962]">
                Read-only preview
              </span>
              <span
                className={`inline-flex items-center gap-1.5 -rotate-[4deg] rounded-[4px] border border-[#166534] outline outline-1 outline-[#166534] outline-offset-2 bg-[#ecf7f0] px-2.5 py-1 font-mono text-[11px] font-semibold tracking-[0.06em] text-[#166534] transition-all duration-[220ms] ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
                  card.isReadyToMatch
                    ? "opacity-100 scale-100"
                    : "opacity-0 scale-115 pointer-events-none"
                }`}
              >
                <svg
                  className="h-3 w-3 shrink-0"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path
                    d="m3.5 8.5 3 3 6-6.5"
                    strokeLinecap="square"
                    strokeLinejoin="miter"
                  />
                </svg>
                READY TO MATCH
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const total = LOGIN_SCENE_HIGHLIGHTS.length;
  const effectiveHighlights = prefersReducedMotion ? total : highlightedCount;
  const effectiveNotes = prefersReducedMotion ? total : notedCount;
  const effectiveStamp = prefersReducedMotion ? true : stampLanded;

  return (
    <div className="relative w-full flex flex-col items-center gap-4">
      <div className="sr-only">
        Sample Telegram job post for Junior Backend Intern at Kora Cloud Labs.
        Matched: Class of 2028 fits. Needs your confirmation: Work authorization.
        Missing: Docker. Verdict: Eligible, 6 days left.
      </div>

      <div
        aria-hidden="true"
        className="relative w-full max-w-[380px] xl:max-w-[460px]"
      >
        <div
          className="absolute inset-0 translate-x-4 translate-y-2.5 rotate-[2deg] rounded-[4px] border border-[#cbc5b9] bg-[#f3f0ea]"
          style={{ opacity: 0.92 }}
        />

        <div
          className="relative -rotate-[1.5deg] rounded-[4px] border border-[#cbc5b9] bg-[#ffffff] text-[#18181b] shadow-[0_2px_8px_rgba(0,0,0,0.18)] p-5 xl:p-6 space-y-4"
          style={{
            backgroundImage:
              "radial-gradient(rgba(24,24,27,0.03) 1px, transparent 0)",
            backgroundSize: "12px 12px",
          }}
        >
          <SheetFoldCorner />

          <div className="flex items-center justify-between gap-2 border-b border-[#e4e0d8] pb-2.5 pr-6">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#595962]">
              TELEGRAM · @TECH_OPPS
            </span>
            <span className="font-mono text-[10px] text-[#595962] tabular-nums">
              May 12
            </span>
          </div>

          {/* 7-line messy Telegram post (visible at 0ms) */}
          <div className="text-[12.5px] leading-[20px] text-[#4a4a52] whitespace-pre-line">
            {LOGIN_SCENE_POST.map((seg, idx) => {
              if (!seg.highlightId) {
                return <span key={idx}>{seg.text}</span>;
              }
              const hIdx = LOGIN_SCENE_HIGHLIGHTS.findIndex(
                (item) => item.id === seg.highlightId
              );
              const h = LOGIN_SCENE_HIGHLIGHTS[hIdx];
              const isLit = hIdx !== -1 && effectiveHighlights > hIdx;

              return (
                <Fragment key={idx}>
                  <span
                    className={`oh-marker px-0.5 text-[#18181b] font-medium ${
                      isLit ? "oh-marker-active" : ""
                    }`}
                    style={{
                      backgroundImage:
                        "linear-gradient(rgba(22, 101, 52, 0.32), rgba(22, 101, 52, 0.32))",
                      transitionDuration: "400ms",
                    }}
                  >
                    {seg.text}
                  </span>
                  {h && isLit ? (
                    <sup className="xl:hidden ml-0.5 font-mono text-[9px] font-bold text-[#166534]">
                      {h.badgeNumber}
                    </sup>
                  ) : null}
                </Fragment>
              );
            })}
          </div>

          {/* >=1280px Margin Notes with 1px leader lines */}
          <div className="hidden xl:block pt-2 border-t border-[#e4e0d8] space-y-2">
            {LOGIN_SCENE_HIGHLIGHTS.map((item, idx) => {
              const visible = effectiveNotes > idx;
              return (
                <div
                  key={item.id}
                  className={`flex items-center gap-2 text-[11px] transition-all duration-250 ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
                    visible
                      ? "opacity-100 translate-x-0"
                      : "opacity-0 -translate-x-1"
                  }`}
                >
                  <svg
                    className="h-3 w-5 shrink-0 text-[#595962]"
                    viewBox="0 0 20 12"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M0 6H18"
                      stroke="currentColor"
                      strokeWidth="1"
                      strokeLinecap="square"
                    />
                    <rect
                      x="16"
                      y="4"
                      width="4"
                      height="4"
                      fill="currentColor"
                    />
                  </svg>
                  <span
                    className={`rounded-[3px] border px-1.5 py-0.5 font-mono text-[10px] font-semibold shrink-0 ${noteToneClass(
                      item.status
                    )}`}
                  >
                    {item.statusLabel}
                  </span>
                  <span className="truncate text-[#4a4a52]">
                    &ldquo;{item.reason}&rdquo;
                  </span>
                </div>
              );
            })}
          </div>

          {/* 1024-1279px Compact Numbered Legend */}
          <div className="xl:hidden pt-2 border-t border-[#e4e0d8] flex flex-wrap gap-1.5">
            {LOGIN_SCENE_HIGHLIGHTS.map((item, idx) => {
              const visible = effectiveNotes > idx;
              return (
                <span
                  key={item.id}
                  className={`inline-flex items-center gap-1 rounded-[3px] border px-1.5 py-0.5 font-mono text-[10px] font-medium transition-opacity duration-250 ${noteToneClass(
                    item.status
                  )} ${visible ? "opacity-100" : "opacity-0"}`}
                >
                  <span>{item.badgeNumber}.</span>
                  <span>{item.reason}</span>
                </span>
              );
            })}
          </div>

          {/* Bottom-right Rubber Stamp */}
          <div className="pt-1 flex justify-end">
            <span
              className={`inline-flex items-center gap-1.5 -rotate-[4deg] rounded-[4px] border border-[#166534] outline outline-1 outline-[#166534] outline-offset-2 bg-[#ecf7f0] px-2.5 py-1 font-mono text-[11px] font-semibold tracking-[0.05em] text-[#166534] transition-all duration-[220ms] ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
                effectiveStamp
                  ? "opacity-100 scale-100"
                  : "opacity-0 scale-115"
              }`}
            >
              <svg
                className="h-3 w-3 shrink-0"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path
                  d="m3.5 8.5 3 3 6-6.5"
                  strokeLinecap="square"
                  strokeLinejoin="miter"
                />
              </svg>
              ELIGIBLE · 6 DAYS LEFT
            </span>
          </div>
        </div>
      </div>

      {/* Real Replay button (comes last in tab order) */}
      <div className="h-7 flex items-center">
        {!prefersReducedMotion && effectiveStamp ? (
          <button
            type="button"
            onClick={handleReplay}
            className="cursor-pointer font-mono text-xs text-[var(--ink-panel-muted)] hover:text-[var(--ink-panel-fg)] underline underline-offset-4 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-panel-fg)] rounded-[4px] px-2 py-1"
          >
            Replay
          </button>
        ) : null}
      </div>
    </div>
  );
}
