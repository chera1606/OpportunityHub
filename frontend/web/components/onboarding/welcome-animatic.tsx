"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  DEFAULT_ONBOARDING_STATE,
  ONBOARDING_REPLAY_EVENT,
  readOnboardingState,
  subscribeOnboarding,
  updateOnboardingState,
} from "@/lib/onboarding-store";
import type { CandidateProfileDto } from "@/lib/services/profile-service";
import type { JobSourceDto } from "@/lib/services/source-service";
import { InlineProfileBuilder } from "@/components/onboarding/inline-profile-builder";
import { LaunchpadStep } from "@/components/onboarding/launchpad-step";
import { Button } from "@/components/ui/button";

interface MapNode {
  num: string;
  label: string;
  sub: string;
  headline: string;
  narration: string;
  kind: "gather" | "profile" | "verify" | "pipeline";
}

const NODES: MapNode[] = [
  {
    num: "01",
    label: "Sources gather",
    sub: "Telegram, boards, RSS",
    headline: "Scattered posts converge into one calm feed.",
    narration:
      "OpportunityHub collects internships, scholarships, and jobs from Telegram channels, Remotive, The Muse, and custom RSS feeds—removing duplicates automatically.",
    kind: "gather",
  },
  {
    num: "02",
    label: "Profile builds",
    sub: "From your CV or role",
    headline: "Upload your CV and watch your verified profile assemble.",
    narration:
      "The agent reads your PDF or DOCX, extracts your degree, graduation year, and skills, and builds your profile live—nothing is ever fabricated.",
    kind: "profile",
  },
  {
    num: "03",
    label: "Honest verdict",
    sub: "Exact sentence proof",
    headline: "Know if you qualify before you spend an hour applying.",
    narration:
      "Every posting is checked against your real profile and shows the exact sentence from the listing that qualifies or blocks you.",
    kind: "verify",
  },
  {
    num: "04",
    label: "Pipeline & replies",
    sub: "You stay in control",
    headline: "Track deadlines, drafts, and employer replies in one place.",
    narration:
      "Move saved roles from Discovered to Ready to Submitted, catch employer email replies, and approve AI-assisted drafts—nothing is sent without you.",
    kind: "pipeline",
  },
];

const SCENE_MS = 4000;
const TOTAL_SEC = (NODES.length * SCENE_MS) / 1000;

function formatTimecode(index: number): string {
  const sec = Math.min(TOTAL_SEC, index * (SCENE_MS / 1000));
  return `00:${String(sec).padStart(2, "0")} / 00:${String(TOTAL_SEC).padStart(2, "0")}`;
}

function Scene3DVisual({
  kind,
  reducedMotion,
}: {
  kind: MapNode["kind"];
  reducedMotion: boolean;
}) {
  const cardTransform = reducedMotion
    ? undefined
    : {
        transform: "perspective(1100px) rotateX(3deg) rotateY(-2deg)",
        transformStyle: "preserve-3d" as const,
      };

  if (kind === "gather") {
    return (
      <div
        style={cardTransform}
        className="grid sm:grid-cols-[1fr_auto_1fr] items-center gap-3 text-xs motion-safe:animate-[live-rise_320ms_ease-out_both]"
      >
        <div className="space-y-1.5">
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 flex items-center justify-between shadow-sm">
            <span className="font-medium text-[var(--ink)]">Telegram · Afriwork</span>
            <span className="tabular-mono text-[11px] text-[var(--ink-muted)]">12 posts</span>
          </div>
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 flex items-center justify-between shadow-sm">
            <span className="font-medium text-[var(--ink)]">Remotive &amp; The Muse</span>
            <span className="tabular-mono text-[11px] text-[var(--ink-muted)]">18 posts</span>
          </div>
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 flex items-center justify-between shadow-sm">
            <span className="font-medium text-[var(--ink)]">Scholarship RSS</span>
            <span className="tabular-mono text-[11px] text-[var(--ink-muted)]">6 posts</span>
          </div>
        </div>
        <span aria-hidden="true" className="text-center font-semibold text-base text-[var(--accent)]">
          →
        </span>
        <div className="rounded-[10px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] p-4 space-y-1 shadow-[var(--shadow-overlay)]">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--status-matched-fg)]">
            Unified Feed
          </p>
          <p className="text-sm font-semibold text-[var(--ink)]">36 postings gathered</p>
          <p className="text-xs text-[var(--ink-secondary)]">
            Deadlines checked · Duplicates removed
          </p>
        </div>
      </div>
    );
  }

  if (kind === "profile") {
    return (
      <div
        style={cardTransform}
        className="grid sm:grid-cols-[1fr_auto_1fr] items-center gap-3 text-xs motion-safe:animate-[live-rise_320ms_ease-out_both]"
      >
        <div className="rounded-[8px] border border-dashed border-[var(--accent)] bg-[var(--canvas)] p-3.5 space-y-1">
          <p className="font-mono text-[10px] font-semibold uppercase text-[var(--accent)]">
            CV Uploaded
          </p>
          <p className="font-semibold text-[var(--ink)]">Student_CV_2026.pdf</p>
          <p className="text-[var(--ink-muted)]">Reading education &amp; skills...</p>
        </div>
        <span aria-hidden="true" className="text-center font-semibold text-base text-[var(--accent)]">
          →
        </span>
        <div className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] p-3.5 space-y-1.5 shadow-[var(--shadow-overlay)]">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--ink)]">BSc Computer Science</span>
            <span className="text-[11px] font-medium text-[var(--status-matched-fg)]">Verified ✓</span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="rounded-[6px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2 py-0.5 text-[11px] text-[var(--status-matched-fg)]">
              Python
            </span>
            <span className="rounded-[6px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2 py-0.5 text-[11px] text-[var(--status-matched-fg)]">
              React
            </span>
            <span className="rounded-[6px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2 py-0.5 text-[11px] text-[var(--status-matched-fg)]">
              SQL
            </span>
            <span className="inline-block w-1.5 h-3.5 bg-[var(--accent)] live-caret" aria-hidden="true" />
          </div>
        </div>
      </div>
    );
  }

  if (kind === "verify") {
    return (
      <div
        style={cardTransform}
        className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] p-4 space-y-2 text-xs shadow-[var(--shadow-overlay)] motion-safe:animate-[live-rise_320ms_ease-out_both]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[var(--ink)]">Summer Software Engineering Intern</span>
          <span className="rounded-[6px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--status-matched-fg)]">
            Eligible
          </span>
        </div>
        <blockquote className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 italic text-[var(--ink-secondary)]">
          “Open to BSc/MSc students graduating 2026–2028 with Python or TypeScript.”
        </blockquote>
      </div>
    );
  }

  return (
    <div
      style={cardTransform}
      className="grid sm:grid-cols-3 gap-2.5 text-xs motion-safe:animate-[live-rise_320ms_ease-out_both]"
    >
      <div className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] p-3 space-y-1 shadow-sm">
        <span className="font-mono text-[10px] text-[var(--ink-muted)]">PIPELINE</span>
        <p className="font-semibold text-[var(--ink)]">Discovered → Ready</p>
        <p className="text-[var(--ink-secondary)]">Checklist &amp; deadline</p>
      </div>
      <div className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] p-3 space-y-1 shadow-sm">
        <span className="font-mono text-[10px] text-[var(--ink-muted)]">REPLIES</span>
        <p className="font-semibold text-[var(--ink)]">Interview invite</p>
        <p className="text-[var(--ink-secondary)]">Matched to application</p>
      </div>
      <div className="rounded-[8px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] p-3 space-y-1 text-[var(--status-matched-fg)] shadow-[var(--shadow-overlay)]">
        <span className="font-mono text-[10px]">YOUR CONTROL</span>
        <p className="font-semibold">Approve &amp; Copy</p>
        <p>Nothing auto-sent</p>
      </div>
    </div>
  );
}

export function WelcomeAnimatic({
  userId,
  profile,
  sources,
  onboardingCompletedAt,
  savedCount,
  forceOpen = false,
  onDone,
  onProfileSaved,
  onStartDiscover,
  onCheckJob,
}: {
  userId: string;
  profile: CandidateProfileDto;
  sources: JobSourceDto[];
  onboardingCompletedAt: string | null;
  savedCount: number;
  forceOpen?: boolean;
  onDone?: () => void;
  onProfileSaved?: () => void;
  onStartDiscover?: (query: string) => void;
  onCheckJob?: (payload: { url: string; rawText: string }) => void;
}) {
  const state = useSyncExternalStore(
    subscribeOnboarding,
    () => readOnboardingState(userId),
    () => DEFAULT_ONBOARDING_STATE
  );

  const [replayed, setReplayed] = useState(false);
  const [step, setStep] = useState<"intro" | "builder" | "launchpad">("intro");
  const [activeIndex, setActiveIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  const profileIncomplete =
    !profile.targetRole.trim() || profile.skills.length === 0;

  const shouldShow =
    forceOpen ||
    replayed ||
    (!state.welcomeSkipped &&
      !state.optedOutPermanently &&
      !onboardingCompletedAt &&
      savedCount === 0);

  const effectiveStep =
    !forceOpen && !replayed && state.welcomeSeen && step === "intro"
      ? profileIncomplete
        ? "builder"
        : "launchpad"
      : step;

  useEffect(() => {
    function onReplay() {
      setReplayed(true);
      setStep("intro");
      setActiveIndex(0);
      setPlaying(true);
    }
    window.addEventListener(ONBOARDING_REPLAY_EVENT, onReplay);
    return () => window.removeEventListener(ONBOARDING_REPLAY_EVENT, onReplay);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const isLowData =
      document.documentElement.getAttribute("data-low-data") === "true";
    const t = window.setTimeout(() => {
      const reduced = Boolean(mq?.matches) || isLowData;
      setReducedMotion(reduced);
      if (reduced) setPlaying(false);
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!shouldShow || !playing || reducedMotion || effectiveStep !== "intro") {
      return;
    }
    const interval = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % NODES.length);
    }, SCENE_MS);
    return () => window.clearInterval(interval);
  }, [shouldShow, playing, reducedMotion, effectiveStep]);

  useEffect(() => {
    if (!shouldShow) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setPlaying(false);
        setStep("builder");
        return;
      }
      if (
        (e.code === "Space" || e.key === " ") &&
        effectiveStep === "intro" &&
        !reducedMotion
      ) {
        const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
        if (
          tag === "button" ||
          tag === "a" ||
          tag === "input" ||
          tag === "textarea" ||
          tag === "select"
        ) {
          return;
        }
        e.preventDefault();
        setPlaying((p) => !p);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shouldShow, effectiveStep, reducedMotion]);

  if (!shouldShow) return null;

  function handleStartProfile() {
    updateOnboardingState(userId, { welcomeSeen: true });
    setPlaying(false);
    setStep("builder");
  }

  function handleCompleteBuilder() {
    updateOnboardingState(userId, { welcomeSeen: true });
    onProfileSaved?.();
    setStep("launchpad");
  }

  function finishLaunchpad() {
    updateOnboardingState(userId, {
      welcomeSeen: true,
      welcomeSkipped: true,
    });
    setReplayed(false);
    onDone?.();
  }

  if (effectiveStep === "builder") {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-[var(--canvas)]">
        <InlineProfileBuilder
          profile={profile}
          onBackToIntro={() => setStep("intro")}
          onSkip={() => {
            updateOnboardingState(userId, {
              welcomeSeen: true,
              welcomeSkipped: true,
            });
            setReplayed(false);
            onDone?.();
          }}
          onComplete={handleCompleteBuilder}
        />
      </div>
    );
  }

  if (effectiveStep === "launchpad") {
    const firstName = profile.name?.trim().split(/\s+/)[0] || "";
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-[var(--canvas)]">
        <LaunchpadStep
          firstName={firstName}
          targetRole={profile.targetRole || ""}
          initialSources={sources}
          onBackToBuilder={() => setStep("builder")}
          onSkipToHub={finishLaunchpad}
          onSearchBoards={(q) => {
            updateOnboardingState(userId, { welcomeSeen: true });
            setReplayed(false);
            if (onStartDiscover) {
              onStartDiscover(q);
            } else {
              onDone?.();
            }
          }}
          onCheckJob={(payload) => {
            updateOnboardingState(userId, { welcomeSeen: true });
            setReplayed(false);
            if (onCheckJob) {
              onCheckJob(payload);
            } else {
              onDone?.();
            }
          }}
        />
      </div>
    );
  }

  const activeNode = NODES[activeIndex] ?? NODES[0];
  const progressPct = (activeIndex / (NODES.length - 1)) * 100;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to OpportunityHub"
      onClick={(e) => {
        if (reducedMotion || effectiveStep !== "intro") return;
        const target = e.target as HTMLElement | null;
        if (target?.closest("button, a, input, textarea, select, [role='tab']")) {
          return;
        }
        setPlaying((p) => !p);
      }}
      className="fixed inset-0 z-50 overflow-y-auto bg-[var(--ink-panel)] text-[var(--ink-panel-fg)]"
    >
      <div className="min-h-full max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-10 flex flex-col justify-between gap-8">
        {/* Top Bar (Brand only — controls live at the bottom) */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--ink-panel-fg)] text-xs font-bold text-[var(--ink-panel)]">
              OH
            </span>
            <span className="text-sm font-semibold tracking-tight text-[var(--ink-panel-fg)]">
              OpportunityHub
            </span>
          </div>
        </div>

        {/* Hero + 4-Node Connected Timeline */}
        <div className="space-y-8">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--ink-panel-matched)]">
              Welcome to your hub
            </p>
            <h1 className="font-serif-display text-4xl sm:text-6xl leading-[1.0] tracking-tight text-[var(--ink-panel-fg)]">
              Your search, mapped.
            </h1>
          </div>

          <div className="relative pt-2">
            <div
              aria-hidden="true"
              className="hidden sm:block absolute top-[19px] left-[6%] right-[6%] h-[2px] border-t border-dashed border-[var(--ink-panel-frame)]"
            >
              <span
                className="block h-[2px] -mt-[1px] bg-[var(--ink-panel-matched)] transition-[width] duration-300 ease-out motion-reduce:transition-none"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div
              role="tablist"
              aria-label="How OpportunityHub works"
              className="grid grid-cols-2 sm:grid-cols-4 gap-4 relative"
            >
              {NODES.map((node, idx) => {
                const isPast = idx < activeIndex;
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={node.kind}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setActiveIndex(idx);
                      setPlaying(false);
                    }}
                    className="text-left group space-y-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-panel-fg)] rounded-[8px] p-1 -m-1"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-4 w-4 rounded-full border-2 transition-transform duration-200 ${
                          isActive
                            ? "border-[var(--ink-panel-fg)] bg-[var(--ink-panel-matched)] scale-110"
                            : isPast
                              ? "border-[var(--ink-panel-matched)] bg-[var(--ink-panel-matched)]"
                              : "border-[var(--ink-panel-frame)] bg-[var(--ink-panel)]"
                        }`}
                      />
                    </div>
                    <div className="space-y-0.5">
                      <p className="tabular-mono text-[10px] font-semibold text-[var(--ink-panel-muted)]">
                        {node.num}
                      </p>
                      <p
                        className={`text-xs font-semibold ${
                          isActive
                            ? "text-[var(--ink-panel-fg)]"
                            : "text-[var(--ink-panel-muted)] group-hover:text-[var(--ink-panel-fg)]"
                        }`}
                      >
                        {node.label}
                      </p>
                      <p className="text-[11px] text-[var(--ink-panel-muted)]">
                        {node.sub}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3D Floating Warm Paper Stage Card */}
          <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] p-5 sm:p-7 space-y-5 shadow-[var(--shadow-overlay)]">
            <div className="space-y-1">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                {activeNode.num} · {activeNode.label}
              </p>
              <h2 className="font-serif-display text-2xl sm:text-3xl leading-snug text-[var(--ink)]">
                {activeNode.headline}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--ink-secondary)] max-w-2xl">
                {activeNode.narration}
              </p>
            </div>

            <Scene3DVisual
              key={activeNode.kind}
              kind={activeNode.kind}
              reducedMotion={reducedMotion}
            />

            <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)]">
              <p className="text-xs text-[var(--ink-muted)]">
                Next: upload your CV or build your profile in ~30 seconds.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="tabular-mono text-xs text-[var(--ink-muted)] mr-1">
                  {formatTimecode(activeIndex)}
                </span>
                {!reducedMotion ? (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => setPlaying((p) => !p)}
                    className="min-h-[44px] sm:min-h-[40px]"
                  >
                    {playing ? "Pause" : "Play"}
                  </Button>
                ) : null}
                <Button
                  variant="primary"
                  size="md"
                  onClick={handleStartProfile}
                  className="min-h-[44px] sm:min-h-[40px]"
                >
                  Skip →
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
