import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildJourneyChapters,
  canShowCoachmark,
  COACHMARK_COOLDOWN_MS,
  DEFAULT_ONBOARDING_STATE,
  getOnboardingStorageKey,
  markCoachmarkSeen,
  parseOnboardingState,
  readOnboardingState,
  resetOnboardingForReplay,
  shouldShowJourney,
  updateOnboardingState,
} from "@/lib/onboarding-store";

describe("onboarding-store", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
      dispatchEvent: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  it("uses a versioned storage key per userId and tolerates corrupt storage", () => {
    expect(getOnboardingStorageKey("user_42")).toBe("oh:onboarding:v1:user_42");
    expect(parseOnboardingState("{invalid json")).toEqual(
      DEFAULT_ONBOARDING_STATE
    );
    expect(parseOnboardingState(null)).toEqual(DEFAULT_ONBOARDING_STATE);
  });

  it("auto-completes all 5 Journey chapters from real user actions", () => {
    const step1 = buildJourneyChapters(
      { profileReady: false, activeSourcesCount: 0, matchesCount: 0, savedCount: 0 },
      DEFAULT_ONBOARDING_STATE
    );
    expect(step1.completedCount).toBe(0);
    expect(step1.activeChapter?.id).toBe("profile");

    const step3 = buildJourneyChapters(
      { profileReady: true, activeSourcesCount: 2, matchesCount: 0, savedCount: 0 },
      DEFAULT_ONBOARDING_STATE
    );
    expect(step3.completedCount).toBe(2);
    expect(step3.activeChapter?.id).toBe("discover");

    const step4 = buildJourneyChapters(
      { profileReady: true, activeSourcesCount: 2, matchesCount: 4, savedCount: 0 },
      DEFAULT_ONBOARDING_STATE
    );
    expect(step4.completedCount).toBe(3);
    expect(step4.activeChapter?.id).toBe("fit");

    const step5 = buildJourneyChapters(
      { profileReady: true, activeSourcesCount: 2, matchesCount: 4, savedCount: 0 },
      { ...DEFAULT_ONBOARDING_STATE, inspectedFit: true }
    );
    expect(step5.completedCount).toBe(4);
    expect(step5.activeChapter?.id).toBe("track");

    const allDone = buildJourneyChapters(
      { profileReady: true, activeSourcesCount: 2, matchesCount: 4, savedCount: 1 },
      { ...DEFAULT_ONBOARDING_STATE, inspectedFit: true }
    );
    expect(allDone.completedCount).toBe(5);
    expect(allDone.allDone).toBe(true);
    expect(allDone.activeChapter).toBeNull();
  });

  it("persists state, handles permanent opt-out, and supports replay", () => {
    updateOnboardingState("u1", { optedOutPermanently: true, welcomeSeen: true });
    const saved = readOnboardingState("u1");
    expect(saved.optedOutPermanently).toBe(true);
    expect(
      shouldShowJourney({
        onboardingCompletedAt: null,
        savedCount: 0,
        state: saved,
        replayed: false,
      })
    ).toBe(false);

    const replayed = resetOnboardingForReplay("u1");
    expect(replayed.optedOutPermanently).toBe(false);
    expect(replayed.welcomeSeen).toBe(false);
    expect(
      shouldShowJourney({
        onboardingCompletedAt: "2026-12-01T00:00:00Z",
        savedCount: 2,
        state: replayed,
        replayed: true,
      })
    ).toBe(true);
  });

  it("enforces coachmark seen state and cooldown frequency cap", () => {
    const afterFirst = markCoachmarkSeen("u1", "discover-scan", 10_000);
    expect(
      canShowCoachmark({
        id: "discover-scan",
        state: afterFirst,
        onboardingCompletedAt: null,
        savedCount: 0,
        nowMs: 20_000,
      })
    ).toBe(false);

    expect(
      canShowCoachmark({
        id: "fit-proof",
        state: afterFirst,
        onboardingCompletedAt: null,
        savedCount: 0,
        nowMs: 10_000 + COACHMARK_COOLDOWN_MS - 100,
      })
    ).toBe(false);

    expect(
      canShowCoachmark({
        id: "fit-proof",
        state: afterFirst,
        onboardingCompletedAt: null,
        savedCount: 0,
        nowMs: 10_000 + COACHMARK_COOLDOWN_MS + 100,
      })
    ).toBe(true);
  });
});
