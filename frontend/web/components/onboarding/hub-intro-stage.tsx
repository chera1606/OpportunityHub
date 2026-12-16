"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api-browser";
import type { CandidateProfileDto } from "@/lib/services/profile-service";
import type { JobSourceDto } from "@/lib/services/source-service";
import { updateOnboardingState } from "@/lib/onboarding-store";
import { WelcomeAnimatic } from "@/components/onboarding/welcome-animatic";
import { InlineProfileBuilder } from "@/components/onboarding/inline-profile-builder";
import { LaunchpadStep } from "@/components/onboarding/launchpad-step";

const SCATTERED_SHEETS = [
  { x: "-430px", y: "-190px", z: "-210px", r: "-4deg", src: "Telegram", title: "Backend intern", meta: "@ethio_devs" },
  { x: "130px", y: "-240px", z: "-140px", r: "3deg", src: "LinkedIn", title: "Product design intern", meta: "posted 2 days ago" },
  { x: "420px", y: "-130px", z: "-250px", r: "-6deg", src: "Remotive", title: "Junior frontend", meta: "public API" },
  { x: "-300px", y: "30px", z: "-80px", r: "2deg", src: "Telegram", title: "Research assistant", meta: "@health_jobs_et" },
  { x: "320px", y: "70px", z: "-70px", r: "-3deg", src: "Arbeitnow", title: "Data analyst trainee", meta: "public API" },
  { x: "-120px", y: "200px", z: "-180px", r: "5deg", src: "The Muse", title: "Graduate programme", meta: "public API" },
  { x: "430px", y: "220px", z: "-230px", r: "2deg", src: "RemoteOK", title: "Platform engineer", meta: "public API" },
  { x: "-440px", y: "240px", z: "-150px", r: "-2deg", src: "Email", title: "Scholarship circular", meta: "careers office" },
  { x: "70px", y: "-40px", z: "-330px", r: "4deg", src: "Telegram", title: "Graduate trainee", meta: "@grad_et" },
  { x: "-210px", y: "-270px", z: "-300px", r: "-5deg", src: "Web", title: "STEM fellowship", meta: "company site" },
  { x: "270px", y: "190px", z: "-340px", r: "3deg", src: "LinkedIn", title: "Cloud ops trainee", meta: "reposted" },
  { x: "-390px", y: "-70px", z: "-350px", r: "-3deg", src: "RSS", title: "Python intern", meta: "your feed" },
  { x: "200px", y: "310px", z: "-200px", r: "6deg", src: "LinkedIn", title: "Entry platform engineer", meta: "5+ years required" },
  { x: "-70px", y: "310px", z: "-290px", r: "-2deg", src: "Email", title: "Research grant", meta: "deadline extended" },
] as const;

const FULL_INTRO_CSS = `
.oh-intro-root {
  --t: 16s;
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100dvh;
  overflow: hidden;
  background: #18181b;
  color: #faf8f5;
  font-family: var(--font-geist-sans), -apple-system, "Segoe UI", Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 50;
}
.oh-intro-mono {
  font-family: var(--font-geist-mono), ui-monospace, Menlo, monospace;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.09em;
  text-transform: uppercase;
}
.oh-intro-vignette {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at 50% 42%, rgba(250, 248, 245, 0.1), rgba(24, 24, 27, 0) 62%);
  pointer-events: none;
}
.oh-intro-grid {
  position: absolute;
  inset: 0;
  opacity: 0.05;
  background-image: linear-gradient(to right, #faf8f5 1px, transparent 1px), linear-gradient(to bottom, #faf8f5 1px, transparent 1px);
  background-size: 64px 64px;
  pointer-events: none;
}
.oh-intro-frame {
  position: relative;
  width: 1280px;
  height: 820px;
  flex-shrink: 0;
  transform-origin: center center;
}
.oh-intro-stage {
  position: absolute;
  inset: 0;
  perspective: 1500px;
  perspective-origin: 50% 45%;
  pointer-events: none;
}
.oh-intro-world {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
  animation: oh-intro-camera 16s linear infinite;
  animation-fill-mode: both;
}
@keyframes oh-intro-camera {
  0% { transform: translateZ(-60px) rotateX(-11deg) rotateY(24deg) scale(0.96); opacity: 1; }
  22% { transform: translateZ(-10px) rotateX(-6deg) rotateY(10deg) scale(1); }
  42% { transform: translateZ(0) rotateX(-2deg) rotateY(0) scale(1); }
  64% { transform: translateZ(70px) rotateX(0) rotateY(-6deg) scale(1.02); }
  80% { transform: translateZ(0) rotateX(0) rotateY(0) scale(1); }
  93% { transform: translateZ(0) rotateX(0) rotateY(0) scale(1); opacity: 1; }
  100% { transform: translateZ(0) rotateX(0) rotateY(0) scale(1); opacity: 0.3; }
}
.oh-intro-slot { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); }

.oh-intro-sheet {
  width: 210px;
  border-radius: 8px;
  padding: 12px;
  background: #faf8f5;
  color: #18181b;
  box-shadow: 0 18px 40px -24px rgba(0, 0, 0, 0.8);
  animation: oh-intro-sheet 16s linear infinite;
  animation-fill-mode: both;
}
@keyframes oh-intro-sheet {
  0%, 17% { transform: translate3d(var(--x), var(--y), var(--z)) rotate(var(--r)) scale(1); opacity: 1; }
  30% { transform: translate3d(0, 0, 0) rotate(0deg) scale(0.5); opacity: 0.18; }
  34%, 100% { transform: translate3d(0, 0, 0) rotate(0deg) scale(0.42); opacity: 0; }
}
.oh-intro-sheet .top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.oh-intro-sheet .src { font-size: 9px; color: #595962; letter-spacing: 0.1em; }
.oh-intro-sheet .bar { width: 24px; height: 4px; border-radius: 2px; background: #cbc5b9; }
.oh-intro-sheet b { display: block; margin-top: 8px; font-size: 13px; font-weight: 600; line-height: 1.2; }
.oh-intro-sheet i { display: block; margin-top: 4px; font-size: 9px; font-style: normal; color: #595962; letter-spacing: 0.08em; }

.oh-intro-catalog {
  width: 520px;
  border-radius: 10px;
  padding: 16px;
  background: #faf8f5;
  color: #18181b;
  box-shadow: 0 28px 60px -30px rgba(0, 0, 0, 0.9);
  opacity: 0;
  animation: oh-intro-catalog 16s linear infinite;
  animation-fill-mode: both;
}
@keyframes oh-intro-catalog {
  0%, 29% { opacity: 0; transform: translateY(26px); }
  38% { opacity: 1; transform: translateY(0); }
  44% { opacity: 1; transform: translateY(0); }
  49%, 100% { opacity: 0; transform: translateY(-12px); }
}
.oh-intro-catalog .head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; border-bottom: 1px solid #e4e0d8; padding-bottom: 10px; }
.oh-intro-catalog .head b { font-size: 13px; font-weight: 600; }
.oh-intro-catalog .head span { font-size: 10px; color: #595962; }
.oh-intro-crow { display: flex; align-items: center; gap: 12px; padding: 8px 0; border-bottom: 1px solid #e4e0d8; }
.oh-intro-crow:last-child { border-bottom: 0; }
.oh-intro-crow .s { width: 54px; font-size: 9px; color: #595962; letter-spacing: 0.08em; flex: none; }
.oh-intro-crow .t { flex: 1; min-width: 0; font-size: 12px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.oh-intro-crow .t em { font-style: normal; color: #595962; font-weight: 400; margin-left: 6px; }
.oh-intro-crow .o { font-size: 9px; letter-spacing: 0.08em; flex: none; }
.oh-intro-crow .d { width: 42px; text-align: right; font-size: 9px; color: #595962; flex: none; }
.oh-intro-ok { color: #166534; }
.oh-intro-warn { color: #8a5000; }
.oh-intro-soft { color: #595962; }

.oh-intro-hero {
  width: 342px;
  border-radius: 10px;
  padding: 16px;
  background: #faf8f5;
  color: #18181b;
  box-shadow: 0 34px 70px -34px rgba(0, 0, 0, 0.9);
  opacity: 0;
  animation: oh-intro-hero 16s linear infinite;
  animation-fill-mode: both;
}
@keyframes oh-intro-hero {
  0%, 47% { opacity: 0; transform: translate3d(0, 34px, 0) scale(0.84); }
  55% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
  68% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
  74% { opacity: 1; transform: translate3d(-434px, 40px, 0) scale(0.68); }
  90% { opacity: 1; transform: translate3d(-434px, 40px, 0) scale(0.68); }
  94%, 100% { opacity: 0; transform: translate3d(-434px, 40px, 0) scale(0.68); }
}
.oh-intro-hero .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.oh-intro-hero .src { font-size: 9px; color: #595962; }
.oh-intro-hero .flag { font-size: 9px; color: #8a5000; }
.oh-intro-hero h3 { font-size: 15px; font-weight: 600; line-height: 1.15; margin-top: 8px; }
.oh-intro-hero .org { font-size: 11px; color: #595962; margin-top: 2px; }
.oh-intro-quote { margin-top: 12px; padding-left: 10px; border-left: 2px solid #166534; font-size: 11.5px; line-height: 1.6; color: #4a4a52; }
.oh-intro-quote mark { background: rgba(22, 101, 52, 0.22); color: #18181b; font-weight: 500; padding: 0 2px; }
.oh-intro-quote .cite { display: block; margin-top: 4px; font-size: 8.5px; color: #595962; letter-spacing: 0.1em; }
.oh-intro-checks { margin-top: 12px; padding-top: 10px; border-top: 1px solid #e4e0d8; display: flex; flex-direction: column; gap: 6px; }
.oh-intro-chk { display: flex; justify-content: space-between; font-size: 11px; }
.oh-intro-chk em { font-style: normal; color: #4a4a52; }
.oh-intro-chk i { font-style: normal; font-size: 9px; letter-spacing: 0.08em; }
.oh-intro-chk:nth-child(1) { animation: oh-intro-r1 16s linear infinite; }
.oh-intro-chk:nth-child(2) { animation: oh-intro-r2 16s linear infinite; }
.oh-intro-chk:nth-child(3) { animation: oh-intro-r3 16s linear infinite; }
@keyframes oh-intro-r1 { 0%, 56% { opacity: 0; transform: translateY(10px); } 60%, 100% { opacity: 1; transform: none; } }
@keyframes oh-intro-r2 { 0%, 59% { opacity: 0; transform: translateY(10px); } 63%, 100% { opacity: 1; transform: none; } }
@keyframes oh-intro-r3 { 0%, 62% { opacity: 0; transform: translateY(10px); } 66%, 100% { opacity: 1; transform: none; } }
.oh-intro-hero .foot { display: flex; justify-content: space-between; margin-top: 12px; padding-top: 8px; border-top: 1px solid #e4e0d8; font-size: 9px; color: #595962; }

.oh-intro-rail {
  width: 700px;
  border-radius: 10px;
  padding: 16px 20px;
  background: #faf8f5;
  color: #18181b;
  box-shadow: 0 28px 60px -30px rgba(0, 0, 0, 0.9);
  opacity: 0;
  animation: oh-intro-rail 16s linear infinite;
  animation-fill-mode: both;
}
@keyframes oh-intro-rail {
  0%, 69% { opacity: 0; transform: translateY(60px); }
  76% { opacity: 1; transform: translateY(-210px); }
  90% { opacity: 1; transform: translateY(-210px); }
  93%, 100% { opacity: 0; transform: translateY(-210px); }
}
.oh-intro-rail .top { display: flex; justify-content: space-between; align-items: baseline; }
.oh-intro-rail .top b { font-size: 12px; font-weight: 600; }
.oh-intro-rail .top span { font-size: 9px; color: #595962; }
.oh-intro-track { position: relative; margin-top: 16px; display: flex; justify-content: space-between; }
.oh-intro-track .line { position: absolute; left: 0; right: 0; top: 5px; height: 1px; background: #cbc5b9; }
.oh-intro-track .fill { position: absolute; left: 0; top: 5px; height: 1px; width: 100%; background: #166534; transform-origin: left; animation: oh-intro-draw 16s linear infinite; }
@keyframes oh-intro-draw { 0%, 68% { transform: scaleX(0); } 80%, 100% { transform: scaleX(0.74); } }
.oh-intro-stg { width: 92px; display: flex; flex-direction: column; gap: 6px; position: relative; }
.oh-intro-dot { width: 11px; height: 11px; border-radius: 50%; border: 2px solid #cbc5b9; background: #faf8f5; position: relative; z-index: 1; }
.oh-intro-dot.on { border-color: #166534; background: #166534; }
.oh-intro-stg b { font-size: 10px; font-weight: 500; }
.oh-intro-stg span { font-size: 9px; color: #595962; letter-spacing: 0.06em; }

.oh-intro-reply {
  width: 404px;
  border-radius: 10px;
  padding: 16px;
  background: #faf8f5;
  color: #18181b;
  box-shadow: 0 30px 64px -32px rgba(0, 0, 0, 0.9);
  opacity: 0;
  animation: oh-intro-reply 16s linear infinite;
  animation-fill-mode: both;
}
@keyframes oh-intro-reply {
  0%, 79% { opacity: 0; transform: translate(-86px, 68px); }
  86% { opacity: 1; transform: translate(-86px, 40px); }
  90% { opacity: 1; transform: translate(-86px, 40px); }
  93%, 100% { opacity: 0; transform: translate(-86px, 40px); }
}
.oh-intro-reply .row { display: flex; justify-content: space-between; gap: 8px; align-items: center; }
.oh-intro-reply .meta { font-size: 9px; color: #595962; }
.oh-intro-reply .match { font-size: 9px; color: #166534; }
.oh-intro-reply h4 { font-size: 13px; font-weight: 600; margin-top: 8px; }
.oh-intro-reply .who { font-size: 11px; color: #595962; }
.oh-intro-reply .body { margin-top: 8px; padding-left: 10px; border-left: 2px solid #cbc5b9; font-size: 11px; line-height: 1.6; color: #4a4a52; }
.oh-intro-approve { margin-top: 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px; background: #f3f0ea; border-radius: 6px; padding: 8px 10px; }
.oh-intro-approve b { font-size: 11px; font-weight: 500; }
.oh-intro-approve span { font-size: 9px; color: #166534; letter-spacing: 0.08em; }

.oh-intro-advisor {
  width: 404px;
  border-radius: 10px;
  padding: 16px;
  background: #0f0f12;
  color: #faf8f5;
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 30px 64px -32px rgba(0, 0, 0, 0.9);
  opacity: 0;
  animation: oh-intro-advisor 16s linear infinite;
  animation-fill-mode: both;
}
@keyframes oh-intro-advisor {
  0%, 83% { opacity: 0; transform: translate(348px, 64px); }
  89% { opacity: 1; transform: translate(348px, 40px); }
  92% { opacity: 1; transform: translate(348px, 40px); }
  93%, 100% { opacity: 0; transform: translate(348px, 40px); }
}
.oh-intro-advisor .who { font-size: 9px; color: rgba(250, 248, 245, 0.5); }
.oh-intro-advisor .q { margin-top: 6px; font-size: 11.5px; line-height: 1.55; color: rgba(250, 248, 245, 0.7); }
.oh-intro-advisor .a { margin-top: 8px; font-size: 12px; line-height: 1.6; }
.oh-intro-cites { margin-top: 12px; display: flex; gap: 6px; flex-wrap: wrap; }
.oh-intro-cites span { font-size: 9px; color: rgba(250, 248, 245, 0.7); border: 1px solid rgba(250, 248, 245, 0.2); border-radius: 4px; padding: 2px 6px; letter-spacing: 0.06em; }

.oh-intro-mark {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 24px;
  opacity: 0;
  pointer-events: none;
  animation: oh-intro-mark 16s linear infinite;
  animation-fill-mode: both;
  z-index: 20;
}
@keyframes oh-intro-mark {
  0%, 91% { opacity: 0; transform: translateY(18px); pointer-events: none; }
  96%, 100% { opacity: 1; transform: none; pointer-events: auto; }
}
.oh-intro-mark h1 { font-family: var(--font-instrument-serif), Georgia, serif; font-size: 76px; line-height: 1.02; letter-spacing: -0.02em; margin: 0; }
.oh-intro-mark p { margin-top: 12px; font-size: 13px; line-height: 1.7; color: rgba(250, 248, 245, 0.65); max-width: 42ch; }
.oh-intro-cta {
  margin-top: 22px;
  height: 44px;
  padding: 0 22px;
  border-radius: 8px;
  background: #faf8f5;
  color: #18181b;
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  border: none;
}
.oh-intro-cta:hover { opacity: 0.92; }

.oh-intro-paused * { animation-play-state: paused !important; }
.oh-intro-final .oh-intro-stage { display: none; }
.oh-intro-final .oh-intro-mark { animation: none !important; opacity: 1 !important; transform: none !important; pointer-events: auto !important; }
.oh-intro-final .oh-intro-progress i { animation: none !important; width: 100% !important; }

.oh-intro-chrome { position: absolute; left: 0; right: 0; bottom: 0; z-index: 100; pointer-events: auto; padding: 0 32px 24px; }
.oh-intro-chrome-inner { max-width: 768px; margin: 0 auto; display: flex; flex-direction: column; gap: 10px; }
.oh-intro-chrome-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
.oh-intro-chrome-notice { font-size: 10px; color: rgba(250, 248, 245, 0.45); margin: 0; }
.oh-intro-chrome-btns { display: flex; align-items: center; gap: 16px; position: relative; z-index: 101; }
.oh-intro-ctrl-btn { position: relative; z-index: 102; pointer-events: auto; background: transparent; border: none; color: rgba(250, 248, 245, 0.85); font-size: 12px; font-weight: 500; min-height: 36px; padding: 0 10px; cursor: pointer; border-radius: 6px; }
.oh-intro-ctrl-btn:hover { color: #faf8f5; background: rgba(250, 248, 245, 0.1); }

.oh-intro-progress { position: relative; height: 2px; background: rgba(250, 248, 245, 0.15); overflow: hidden; border-radius: 2px; }
.oh-intro-progress i { display: block; height: 100%; background: rgba(250, 248, 245, 0.75); animation: oh-intro-run 16s linear infinite; }
@keyframes oh-intro-run { from { width: 0; } to { width: 100%; } }

@media (prefers-reduced-motion: reduce) {
  .oh-intro-world,
  .oh-intro-sheet,
  .oh-intro-catalog,
  .oh-intro-hero,
  .oh-intro-chk,
  .oh-intro-rail,
  .oh-intro-track .fill,
  .oh-intro-reply,
  .oh-intro-advisor,
  .oh-intro-mark,
  .oh-intro-progress i {
    animation-duration: 16s !important;
    animation-iteration-count: infinite !important;
  }
}
`;

export function HubIntroStage({
  userId,
  profile,
  sources,
}: {
  userId: string;
  profile: CandidateProfileDto;
  sources: JobSourceDto[];
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<"intro" | "record" | "launchpad">("intro");
  const [paused, setPaused] = useState(false);
  const [stageScale, setStageScale] = useState(1);

  useEffect(() => {
    function updateScale() {
      const wScale = window.innerWidth / 1280;
      const hScale = window.innerHeight / 820;
      setStageScale(Math.min(wScale, hScale, 1.15));
    }
    updateScale();
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, []);

  async function completeOnboardingAndGo(targetPath: string, skipped = false) {
    updateOnboardingState(userId, {
      welcomeSeen: true,
      ...(skipped ? { welcomeSkipped: true } : {}),
    });
    try {
      await apiFetch("/api/onboarding", {
        method: "POST",
        body: JSON.stringify({ action: skipped ? "dismiss" : "complete" }),
      });
    } catch {
      // Non-blocking: local onboarding state is already saved.
    }
    router.push(targetPath);
    router.refresh();
  }

  if (phase === "intro") {
    return (
      <WelcomeAnimatic
        forceOpen
        userId={userId}
        profile={profile}
        sources={sources}
        onboardingCompletedAt={null}
        savedCount={0}
        onProfileSaved={() => router.refresh()}
        onDone={() => {
          void completeOnboardingAndGo("/dashboard", true);
        }}
        onStartDiscover={(query) => {
          const params = new URLSearchParams({ autosearch: "1" });
          if (query.trim()) {
            params.set("q", query.trim());
          }
          void completeOnboardingAndGo(`/dashboard?${params.toString()}`);
        }}
        onCheckJob={({ url, rawText }) => {
          const params = new URLSearchParams({ analyze: "1" });
          if (url.trim()) params.set("url", url.trim());
          if (rawText.trim()) params.set("text", rawText.trim().slice(0, 1500));
          void completeOnboardingAndGo(`/dashboard?${params.toString()}`);
        }}
      />
    );
  }

  function handleBuildProfile() {
    setPhase("record");
  }

  if (phase === "record") {
    return (
      <div className="min-h-[100dvh] bg-[var(--canvas)]">
        <InlineProfileBuilder
          profile={profile}
          onBackToIntro={() => setPhase("intro")}
          onSkip={() => {
            void completeOnboardingAndGo("/dashboard", true);
          }}
          onComplete={() => {
            updateOnboardingState(userId, { welcomeSeen: true });
            router.refresh();
            setPhase("launchpad");
          }}
        />
      </div>
    );
  }

  if (phase === "launchpad") {
    const firstName = profile.name?.trim().split(/\s+/)[0] || "there";
    const availability = profile.graduationYear
      ? `Class of ${profile.graduationYear}`
      : undefined;

    return (
      <div className="min-h-[100dvh] bg-[var(--canvas)]">
        <LaunchpadStep
          firstName={firstName}
          fullName={profile.name?.trim() || undefined}
          targetRole={profile.targetRole?.trim() || ""}
          availability={availability}
          initialSources={sources}
          onBackToBuilder={() => setPhase("record")}
          onSkipToHub={() => {
            void completeOnboardingAndGo("/dashboard", true);
          }}
          onSearchBoards={(query) => {
            const params = new URLSearchParams({ autosearch: "1" });
            if (query.trim()) {
              params.set("q", query.trim());
            }
            void completeOnboardingAndGo(`/dashboard?${params.toString()}`);
          }}
          onCheckJob={({ url, rawText }) => {
            const params = new URLSearchParams();
            if (url.trim()) params.set("analyzeUrl", url.trim());
            if (rawText.trim()) params.set("analyzeText", rawText.trim());
            const qs = params.toString();
            void completeOnboardingAndGo(qs ? `/dashboard?${qs}` : "/dashboard");
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`oh-intro-root ${paused ? "oh-intro-paused" : ""}`}
    >
      <style dangerouslySetInnerHTML={{ __html: FULL_INTRO_CSS }} />

      <div className="oh-intro-vignette" />
      <div className="oh-intro-grid" />

      <div
        className="oh-intro-frame"
        style={{ transform: `scale(${stageScale})` }}
      >
        <div className="oh-intro-stage" aria-hidden="true">
          <div className="oh-intro-world">
            {SCATTERED_SHEETS.map((s, idx) => (
              <div key={idx} className="oh-intro-slot">
                <div
                  className="oh-intro-sheet"
                  style={
                    {
                      "--x": s.x,
                      "--y": s.y,
                      "--z": s.z,
                      "--r": s.r,
                    } as React.CSSProperties
                  }
                >
                  <div className="top">
                    <span className="src oh-intro-mono">{s.src}</span>
                    <span className="bar" />
                  </div>
                  <b>{s.title}</b>
                  <i className="oh-intro-mono">{s.meta}</i>
                </div>
              </div>
            ))}

            {/* Beat 2: one catalogue */}
            <div className="oh-intro-slot">
              <div className="oh-intro-catalog">
                <div className="head">
                  <b>One catalogue</b>
                  <span className="oh-intro-mono">6 checked · 8 merged or skipped</span>
                </div>
                <div className="oh-intro-crow">
                  <span className="s oh-intro-mono">Telegram</span>
                  <span className="t">Backend &amp; API Intern<em>Kora Cloud Labs</em></span>
                  <span className="o oh-intro-mono oh-intro-ok">Matched</span>
                  <span className="d oh-intro-mono">19 Dec</span>
                </div>
                <div className="oh-intro-crow">
                  <span className="s oh-intro-mono">Remotive</span>
                  <span className="t">Product Design Intern<em>Looma Studio</em></span>
                  <span className="o oh-intro-mono oh-intro-warn">One answer</span>
                  <span className="d oh-intro-mono">22 Dec</span>
                </div>
                <div className="oh-intro-crow">
                  <span className="s oh-intro-mono">Web</span>
                  <span className="t">STEM Fellowship<em>Meridian Trust</em></span>
                  <span className="o oh-intro-mono oh-intro-ok">Matched</span>
                  <span className="d oh-intro-mono">2 Jan</span>
                </div>
                <div className="oh-intro-crow">
                  <span className="s oh-intro-mono">Arbeitnow</span>
                  <span className="t">Data Analyst Trainee<em>Solis Analytics</em></span>
                  <span className="o oh-intro-mono oh-intro-ok">Matched</span>
                  <span className="d oh-intro-mono">9 Jan</span>
                </div>
                <div className="oh-intro-crow">
                  <span className="s oh-intro-mono">Telegram</span>
                  <span className="t">Research Assistant<em>Meskel Health</em></span>
                  <span className="o oh-intro-mono oh-intro-warn">One answer</span>
                  <span className="d oh-intro-mono">23 Dec</span>
                </div>
                <div className="oh-intro-crow">
                  <span className="s oh-intro-mono">The Muse</span>
                  <span className="t">Graduate Programme<em>Zewditu Group</em></span>
                  <span className="o oh-intro-mono oh-intro-soft">Preferred</span>
                  <span className="d oh-intro-mono">16 Jan</span>
                </div>
              </div>
            </div>

            {/* Beat 3: posting, quote, checks */}
            <div className="oh-intro-slot">
              <div className="oh-intro-hero">
                <div className="row">
                  <span className="src oh-intro-mono">Telegram · @ethio_devs</span>
                  <span className="flag oh-intro-mono">One answer</span>
                </div>
                <h3>Backend &amp; API Intern</h3>
                <p className="org">Kora Cloud Labs · Addis Ababa, hybrid</p>
                <p className="oh-intro-quote">
                  Candidates must be <mark>authorised to work in Ethiopia</mark>. Sponsorship is not available.
                  <span className="cite oh-intro-mono">Requirement · line 9</span>
                </p>
                <div className="oh-intro-checks">
                  <div className="oh-intro-chk">
                    <em>Degree by July 2027</em>
                    <i className="oh-intro-ok oh-intro-mono">Matched</i>
                  </div>
                  <div className="oh-intro-chk">
                    <em>Work authorisation</em>
                    <i className="oh-intro-warn oh-intro-mono">One answer</i>
                  </div>
                  <div className="oh-intro-chk">
                    <em>NGO experience</em>
                    <i className="oh-intro-soft oh-intro-mono">Preferred</i>
                  </div>
                </div>
                <div className="foot oh-intro-mono">
                  <span>FIT 86 · SEPARATE FROM ELIGIBILITY</span>
                  <span>CLOSES 19 DEC</span>
                </div>
              </div>
            </div>

            {/* Beat 4: timeline */}
            <div className="oh-intro-slot">
              <div className="oh-intro-rail">
                <div className="top">
                  <b>Backend &amp; API Intern</b>
                  <span className="oh-intro-mono">Kora Cloud Labs</span>
                </div>
                <div className="oh-intro-track">
                  <span className="line" />
                  <span className="fill" />
                  <div className="oh-intro-stg">
                    <span className="oh-intro-dot on" />
                    <b>Found</b>
                    <span className="oh-intro-mono">12 Dec</span>
                  </div>
                  <div className="oh-intro-stg">
                    <span className="oh-intro-dot on" />
                    <b>Saved</b>
                    <span className="oh-intro-mono">12 Dec</span>
                  </div>
                  <div className="oh-intro-stg">
                    <span className="oh-intro-dot on" />
                    <b>Draft ready</b>
                    <span className="oh-intro-mono">13 Dec</span>
                  </div>
                  <div className="oh-intro-stg">
                    <span className="oh-intro-dot on" />
                    <b>Submitted</b>
                    <span className="oh-intro-mono">14 Dec</span>
                  </div>
                  <div className="oh-intro-stg">
                    <span className="oh-intro-dot" />
                    <b>Interview</b>
                    <span className="oh-intro-mono">16 Dec</span>
                  </div>
                  <div className="oh-intro-stg">
                    <span className="oh-intro-dot" />
                    <b>Decision</b>
                    <span className="oh-intro-mono">—</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Beat 5: reply */}
            <div className="oh-intro-slot">
              <div className="oh-intro-reply">
                <div className="row">
                  <span className="meta oh-intro-mono">Interview · 9 Dec</span>
                  <span className="match oh-intro-mono">Matched to your application</span>
                </div>
                <h4>Interview invitation</h4>
                <p className="who">Hanna Bekele, Kora Cloud Labs</p>
                <p className="body">
                  We would like to invite you to a 45-minute interview on Tuesday 16 December at 10:00 EAT.
                </p>
                <div className="oh-intro-approve">
                  <b>Confirm Tue 16 Dec, 10:00 EAT</b>
                  <span className="oh-intro-mono">Approve</span>
                </div>
              </div>
            </div>

            {/* Beat 6: advisor */}
            <div className="oh-intro-slot">
              <div className="oh-intro-advisor">
                <p className="who oh-intro-mono">Advisor · asked by you</p>
                <p className="q">Do I need sponsorship to apply?</p>
                <p className="a">
                  No. Line 9 requires authorisation to work in Ethiopia and states that sponsorship is not available. Your profile already confirms it.
                </p>
                <div className="oh-intro-cites">
                  <span className="oh-intro-mono">[1] Posting · line 9</span>
                  <span className="oh-intro-mono">[2] Your CV · page 1</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* End wordmark + primary CTA */}
      <div className="oh-intro-mark">
        <h1>OpportunityHub</h1>
        <p>
          Every requirement checked against your own record, and nothing sent without you.
        </p>
        <button
          type="button"
          onClick={handleBuildProfile}
          className="oh-intro-cta"
        >
          Build my profile →
        </button>
      </div>

      {/* Bottom chrome */}
      <div className="oh-intro-chrome">
        <div className="oh-intro-chrome-inner">
          <div className="oh-intro-progress">
            <i />
          </div>
          <div className="oh-intro-chrome-row">
            <p className="oh-intro-mono oh-intro-chrome-notice">
              Sample posting and CV · your own record appears after setup
            </p>
            <div className="oh-intro-chrome-btns">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="oh-intro-ctrl-btn"
              >
                {paused ? "Resume" : "Pause"}
              </button>
              <button
                type="button"
                onClick={handleBuildProfile}
                className="oh-intro-ctrl-btn"
              >
                Skip →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
