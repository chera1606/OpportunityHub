import type { NavKey } from "@/components/shell/nav-config";
import { CHORD_SHORTCUTS } from "@/components/shell/nav-config";
import {
  resolveActiveOnboardingStep,
  type OnboardingProgress,
} from "@/lib/onboarding-guide";

export function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/replies") {
    return pathname === "/replies" || pathname.startsWith("/replies/");
  }
  return pathname === href;
}

export function getNavBadge(
  key: NavKey,
  counts: {
    urgentDeadlinesCount: number;
    repliesUnread: number;
  }
): number | null {
  if (key === "pipeline" && counts.urgentDeadlinesCount > 0) {
    return counts.urgentDeadlinesCount;
  }
  if (key === "replies" && counts.repliesUnread > 0) {
    return counts.repliesUnread;
  }
  return null;
}

export function resolveShowLabels({
  storedPref,
  isFirstRunGuideActive,
}: {
  storedPref: string | null;
  isFirstRunGuideActive: boolean;
}): boolean {
  if (storedPref === "1") return true;
  if (storedPref === "0") return false;
  return isFirstRunGuideActive;
}

export function resolveChordHref(key: string): string | null {
  const normalized = key.trim().toLowerCase();
  return CHORD_SHORTCUTS[normalized] ?? null;
}

export type JourneyDotTarget = "profile" | "dashboard" | "pipeline" | null;

export function resolveJourneyDotTarget({
  progress,
  onboardingCompletedAt,
  dismissedLocally,
}: {
  progress?: OnboardingProgress;
  onboardingCompletedAt?: string | null;
  dismissedLocally: boolean;
}): JourneyDotTarget {
  if (!progress || onboardingCompletedAt || dismissedLocally) {
    return null;
  }
  const active = resolveActiveOnboardingStep(progress);
  if (!active) return null;
  if (active.id === "profile") return "profile";
  if (active.id === "discover") return "dashboard";
  if (active.id === "track") return "pipeline";
  return null;
}
