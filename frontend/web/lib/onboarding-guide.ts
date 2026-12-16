export interface OnboardingProgress {
  profileReady: boolean;
  hasMatches: boolean;
  hasSaved: boolean;
}

export interface OnboardingGuideStep {
  id: "profile" | "discover" | "track";
  stepNumber: number;
  chapter: string;
  route: string;
  message: string;
  ctaLabel: string;
}

export const ONBOARDING_STEPS: OnboardingGuideStep[] = [
  {
    id: "profile",
    stepNumber: 1,
    chapter: "1. You",
    route: "/profile",
    message:
      "Add your target role and skills — or upload your CV — so matches show real eligibility proof.",
    ctaLabel: "Open Profile",
  },
  {
    id: "discover",
    stepNumber: 2,
    chapter: "2. Discover",
    route: "/dashboard",
    message:
      "Run Find matches to rank live postings and see the exact source sentence as proof.",
    ctaLabel: "Open Discover",
  },
  {
    id: "track",
    stepNumber: 3,
    chapter: "3. Track",
    route: "/pipeline",
    message:
      "Save one match to start prep, drafts, and deadlines — connect Gmail so employer replies get drafted for approval.",
    ctaLabel: "Open Pipeline",
  },
];

export function resolveActiveOnboardingStep(
  progress: OnboardingProgress
): OnboardingGuideStep | null {
  if (!progress.profileReady) return ONBOARDING_STEPS[0];
  if (!progress.hasMatches) return ONBOARDING_STEPS[1];
  if (!progress.hasSaved) return ONBOARDING_STEPS[2];
  return null;
}

export function countCompletedOnboardingSteps(
  progress: OnboardingProgress
): number {
  return [
    progress.profileReady,
    progress.hasMatches,
    progress.hasSaved,
  ].filter(Boolean).length;
}

export function shouldShowFirstRunGuide({
  onboardingCompletedAt,
  dismissedLocally,
  snoozedSession,
  savedCount,
  replayed,
}: {
  onboardingCompletedAt: string | null;
  dismissedLocally: boolean;
  snoozedSession: boolean;
  savedCount: number;
  replayed: boolean;
}): boolean {
  if (replayed) return true;
  if (onboardingCompletedAt) return false;
  if (dismissedLocally || snoozedSession) return false;
  // Returning experts with saved opportunities never see unsolicited tutorials
  if (savedCount > 0) return false;
  return true;
}
