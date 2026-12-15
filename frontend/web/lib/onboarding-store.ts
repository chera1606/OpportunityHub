export const ONBOARDING_STORAGE_VERSION = 1;
export const ONBOARDING_CHANGE_EVENT = "oh:onboarding-v1-change";
export const ONBOARDING_REPLAY_EVENT = "oh:onboarding-v1-replay";

export const COACHMARK_COOLDOWN_MS = 2500;

export interface OnboardingState {
  version: 1;
  welcomeSeen: boolean;
  welcomeSkipped: boolean;
  inspectedFit: boolean;
  journeyDismissed: boolean;
  journeyCompleted: boolean;
  optedOutPermanently: boolean;
  seenCoachmarks: string[];
  seenFeatureTips: string[];
  lastHintShownAt: number | null;
}

export const DEFAULT_ONBOARDING_STATE: OnboardingState = {
  version: 1,
  welcomeSeen: false,
  welcomeSkipped: false,
  inspectedFit: false,
  journeyDismissed: false,
  journeyCompleted: false,
  optedOutPermanently: false,
  seenCoachmarks: [],
  seenFeatureTips: [],
  lastHintShownAt: null,
};

export interface JourneySignals {
  profileReady: boolean;
  activeSourcesCount: number;
  matchesCount: number;
  savedCount: number;
}

export type JourneyChapterId =
  | "profile"
  | "sources"
  | "discover"
  | "fit"
  | "track";

export interface JourneyChapter {
  id: JourneyChapterId;
  number: number;
  title: string;
  description: string;
  href: string;
  ctaLabel: string;
  done: boolean;
  active: boolean;
}

export function getOnboardingStorageKey(userId: string): string {
  const safeId = userId.trim() || "anonymous";
  return `oh:onboarding:v${ONBOARDING_STORAGE_VERSION}:${safeId}`;
}

export function parseOnboardingState(raw: string | null): OnboardingState {
  if (!raw) return { ...DEFAULT_ONBOARDING_STATE };
  try {
    const parsed = JSON.parse(raw) as Partial<OnboardingState> | null;
    if (!parsed || typeof parsed !== "object") {
      return { ...DEFAULT_ONBOARDING_STATE };
    }
    return {
      version: 1,
      welcomeSeen: Boolean(parsed.welcomeSeen),
      welcomeSkipped: Boolean(parsed.welcomeSkipped),
      inspectedFit: Boolean(parsed.inspectedFit),
      journeyDismissed: Boolean(parsed.journeyDismissed),
      journeyCompleted: Boolean(parsed.journeyCompleted),
      optedOutPermanently: Boolean(parsed.optedOutPermanently),
      seenCoachmarks: Array.isArray(parsed.seenCoachmarks)
        ? parsed.seenCoachmarks.filter((x): x is string => typeof x === "string")
        : [],
      seenFeatureTips: Array.isArray(parsed.seenFeatureTips)
        ? parsed.seenFeatureTips.filter((x): x is string => typeof x === "string")
        : [],
      lastHintShownAt:
        typeof parsed.lastHintShownAt === "number" &&
        Number.isFinite(parsed.lastHintShownAt)
          ? parsed.lastHintShownAt
          : null,
    };
  } catch {
    return { ...DEFAULT_ONBOARDING_STATE };
  }
}

const snapshotCache = new Map<
  string,
  { raw: string | null; state: OnboardingState }
>();

export function readOnboardingState(userId: string): OnboardingState {
  if (typeof window === "undefined") return DEFAULT_ONBOARDING_STATE;
  const key = getOnboardingStorageKey(userId);
  try {
    const raw = window.localStorage.getItem(key);
    const cached = snapshotCache.get(key);
    if (cached && cached.raw === raw) {
      return cached.state;
    }
    const parsed = parseOnboardingState(raw);
    snapshotCache.set(key, { raw, state: parsed });
    return parsed;
  } catch {
    return DEFAULT_ONBOARDING_STATE;
  }
}

export function writeOnboardingState(
  userId: string,
  next: OnboardingState
): OnboardingState {
  if (typeof window === "undefined") return next;
  try {
    window.localStorage.setItem(
      getOnboardingStorageKey(userId),
      JSON.stringify(next)
    );
    window.dispatchEvent(new Event(ONBOARDING_CHANGE_EVENT));
  } catch {
    // Ignore storage quota or private-browsing errors gracefully
  }
  return next;
}

export function updateOnboardingState(
  userId: string,
  patch: Partial<OnboardingState>
): OnboardingState {
  const current = readOnboardingState(userId);
  const next: OnboardingState = {
    ...current,
    ...patch,
    version: 1,
  };
  return writeOnboardingState(userId, next);
}

export function resetOnboardingForReplay(userId: string): OnboardingState {
  const current = readOnboardingState(userId);
  const next: OnboardingState = {
    ...DEFAULT_ONBOARDING_STATE,
    seenFeatureTips: current.seenFeatureTips,
  };
  writeOnboardingState(userId, next);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ONBOARDING_REPLAY_EVENT));
  }
  return next;
}

export function subscribeOnboarding(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onChange);
  window.addEventListener(ONBOARDING_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(ONBOARDING_CHANGE_EVENT, onChange);
  };
}

export function buildJourneyChapters(
  signals: JourneySignals,
  state: OnboardingState
): {
  chapters: JourneyChapter[];
  completedCount: number;
  allDone: boolean;
  activeChapter: JourneyChapter | null;
} {
  const doneFlags: Record<JourneyChapterId, boolean> = {
    profile: signals.profileReady,
    sources: signals.activeSourcesCount > 0,
    discover: signals.matchesCount > 0,
    fit:
      state.inspectedFit || (signals.matchesCount > 0 && signals.savedCount > 0),
    track: signals.savedCount > 0,
  };

  const base: Array<Omit<JourneyChapter, "done" | "active">> = [
    {
      id: "profile",
      number: 1,
      title: "Tell us about you",
      description: "Upload your CV or add your target role and skills.",
      href: "/profile?returnTo=/dashboard&welcome=1",
      ctaLabel: "Open Profile",
    },
    {
      id: "sources",
      number: 2,
      title: "Choose where to look",
      description: "Keep built-in boards on or add a Telegram or RSS feed.",
      href: "/sources",
      ctaLabel: "Open Sources",
    },
    {
      id: "discover",
      number: 3,
      title: "Find opportunities",
      description: "Click Find matching jobs to scan your active sources.",
      href: "/dashboard",
      ctaLabel: "Find matching jobs",
    },
    {
      id: "fit",
      number: 4,
      title: "Check your fit",
      description: "Open a job to see the exact sentence proof.",
      href: "/dashboard",
      ctaLabel: "Inspect a job",
    },
    {
      id: "track",
      number: 5,
      title: "Prepare and track",
      description: "Save one opportunity to track checklists and deadlines.",
      href: "/pipeline",
      ctaLabel: "Open Pipeline",
    },
  ];

  let foundFirstIncomplete = false;
  const chapters: JourneyChapter[] = base.map((item) => {
    const done = doneFlags[item.id];
    const active = !done && !foundFirstIncomplete;
    if (active) foundFirstIncomplete = true;
    return { ...item, done, active };
  });

  const completedCount = chapters.filter((c) => c.done).length;
  const allDone = completedCount === chapters.length;
  const activeChapter = chapters.find((c) => c.active) ?? null;

  return { chapters, completedCount, allDone, activeChapter };
}

export function shouldShowJourney({
  onboardingCompletedAt,
  savedCount,
  state,
  replayed,
}: {
  onboardingCompletedAt: string | null;
  savedCount: number;
  state: OnboardingState;
  replayed: boolean;
}): boolean {
  if (replayed) return true;
  if (state.optedOutPermanently || state.journeyDismissed || state.journeyCompleted) {
    return false;
  }
  if (onboardingCompletedAt) return false;
  // Returning/expert students with saved opportunities don't see unsolicited tutorials
  if (savedCount > 0) return false;
  return true;
}

export function canShowCoachmark({
  id,
  state,
  onboardingCompletedAt,
  savedCount,
  nowMs = Date.now(),
}: {
  id: string;
  state: OnboardingState;
  onboardingCompletedAt: string | null;
  savedCount: number;
  nowMs?: number;
}): boolean {
  if (state.optedOutPermanently) return false;
  if (onboardingCompletedAt || savedCount > 0) return false;
  if (state.seenCoachmarks.includes(id)) return false;
  if (
    state.lastHintShownAt !== null &&
    nowMs - state.lastHintShownAt < COACHMARK_COOLDOWN_MS
  ) {
    return false;
  }
  return true;
}

export function markCoachmarkSeen(
  userId: string,
  id: string,
  nowMs = Date.now()
): OnboardingState {
  const current = readOnboardingState(userId);
  const seenCoachmarks = current.seenCoachmarks.includes(id)
    ? current.seenCoachmarks
    : [...current.seenCoachmarks, id];
  return updateOnboardingState(userId, {
    seenCoachmarks,
    lastHintShownAt: nowMs,
  });
}

export function markFeatureTipSeen(
  userId: string,
  tipId: string
): OnboardingState {
  const current = readOnboardingState(userId);
  const seenFeatureTips = current.seenFeatureTips.includes(tipId)
    ? current.seenFeatureTips
    : [...current.seenFeatureTips, tipId];
  return updateOnboardingState(userId, { seenFeatureTips });
}
