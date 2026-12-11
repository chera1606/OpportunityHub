export interface OnboardingProgress {
  profileReady: boolean;
  hasActiveSource: boolean;
  hasMatches: boolean;
  hasSaved: boolean;
}

export interface OnboardingGuideStep {
  id: "profile" | "sources" | "discover" | "pipeline";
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
    message: "Add your target role, skills, or CV so eligibility checks use real facts.",
    ctaLabel: "Open Profile",
  },
  {
    id: "sources",
    stepNumber: 2,
    chapter: "2. Sources",
    route: "/sources",
    message: "Turn on job boards or paste a public Telegram channel you already follow.",
    ctaLabel: "Open Sources",
  },
  {
    id: "discover",
    stepNumber: 3,
    chapter: "3. Discover",
    route: "/dashboard",
    message: "Click Find matches to rank postings and see exact sentence proof.",
    ctaLabel: "Open Discover",
  },
  {
    id: "pipeline",
    stepNumber: 4,
    chapter: "4. Track",
    route: "/pipeline",
    message: "Save one match to start your prep checklist, draft, and deadline tracker.",
    ctaLabel: "Open Pipeline",
  },
];

export function resolveActiveOnboardingStep(
  progress: OnboardingProgress
): OnboardingGuideStep | null {
  if (!progress.profileReady) return ONBOARDING_STEPS[0];
  if (!progress.hasActiveSource) return ONBOARDING_STEPS[1];
  if (!progress.hasMatches) return ONBOARDING_STEPS[2];
  if (!progress.hasSaved) return ONBOARDING_STEPS[3];
  return null;
}

export function countCompletedOnboardingSteps(
  progress: OnboardingProgress
): number {
  return [
    progress.profileReady,
    progress.hasActiveSource,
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
