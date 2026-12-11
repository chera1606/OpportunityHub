import { describe, expect, it } from "vitest";
import {
  countCompletedOnboardingSteps,
  ONBOARDING_STEPS,
  resolveActiveOnboardingStep,
  shouldShowFirstRunGuide,
} from "@/lib/onboarding-guide";

describe("onboarding-guide", () => {
  it("keeps every step message concise (<= 20 words)", () => {
    for (const step of ONBOARDING_STEPS) {
      const words = step.message.trim().split(/\s+/).length;
      expect(words).toBeLessThanOrEqual(20);
    }
  });

  it("advances through steps in order as milestones complete", () => {
    expect(
      resolveActiveOnboardingStep({
        profileReady: false,
        hasActiveSource: false,
        hasMatches: false,
        hasSaved: false,
      })?.id
    ).toBe("profile");

    expect(
      resolveActiveOnboardingStep({
        profileReady: true,
        hasActiveSource: false,
        hasMatches: false,
        hasSaved: false,
      })?.id
    ).toBe("sources");

    expect(
      resolveActiveOnboardingStep({
        profileReady: true,
        hasActiveSource: true,
        hasMatches: false,
        hasSaved: false,
      })?.id
    ).toBe("discover");

    expect(
      resolveActiveOnboardingStep({
        profileReady: true,
        hasActiveSource: true,
        hasMatches: true,
        hasSaved: false,
      })?.id
    ).toBe("pipeline");

    expect(
      resolveActiveOnboardingStep({
        profileReady: true,
        hasActiveSource: true,
        hasMatches: true,
        hasSaved: true,
      })
    ).toBeNull();
  });

  it("counts completed steps accurately", () => {
    expect(
      countCompletedOnboardingSteps({
        profileReady: true,
        hasActiveSource: false,
        hasMatches: true,
        hasSaved: false,
      })
    ).toBe(2);
  });

  it("never shows unsolicited guide to returning experts or dismissed users", () => {
    expect(
      shouldShowFirstRunGuide({
        onboardingCompletedAt: null,
        dismissedLocally: false,
        snoozedSession: false,
        savedCount: 0,
        replayed: false,
      })
    ).toBe(true);

    expect(
      shouldShowFirstRunGuide({
        onboardingCompletedAt: "2026-12-10T10:00:00Z",
        dismissedLocally: false,
        snoozedSession: false,
        savedCount: 0,
        replayed: false,
      })
    ).toBe(false);

    expect(
      shouldShowFirstRunGuide({
        onboardingCompletedAt: null,
        dismissedLocally: false,
        snoozedSession: false,
        savedCount: 3,
        replayed: false,
      })
    ).toBe(false);

    expect(
      shouldShowFirstRunGuide({
        onboardingCompletedAt: "2026-12-10T10:00:00Z",
        dismissedLocally: true,
        snoozedSession: true,
        savedCount: 3,
        replayed: true,
      })
    ).toBe(true);
  });
});
