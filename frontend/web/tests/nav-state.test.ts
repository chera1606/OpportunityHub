import { describe, expect, it } from "vitest";
import {
  getNavBadge,
  isRouteActive,
  resolveChordHref,
  resolveJourneyDotTarget,
  resolveShowLabels,
} from "@/lib/nav-state";

describe("nav-state", () => {
  it("detects active routes accurately including /replies subpaths", () => {
    expect(isRouteActive("/today", "/today")).toBe(true);
    expect(isRouteActive("/dashboard", "/dashboard")).toBe(true);
    expect(isRouteActive("/replies", "/replies")).toBe(true);
    expect(isRouteActive("/replies/thread-1", "/replies")).toBe(true);
    expect(isRouteActive("/pipeline", "/replies")).toBe(false);
  });

  it("shows meaningful badges on Pipeline (deadlines) and Replies only when > 0", () => {
    expect(
      getNavBadge("pipeline", { urgentDeadlinesCount: 3, repliesUnread: 2 })
    ).toBe(3);
    expect(
      getNavBadge("pipeline", { urgentDeadlinesCount: 0, repliesUnread: 2 })
    ).toBeNull();
    expect(
      getNavBadge("replies", { urgentDeadlinesCount: 1, repliesUnread: 4 })
    ).toBe(4);
    expect(
      getNavBadge("replies", { urgentDeadlinesCount: 1, repliesUnread: 0 })
    ).toBeNull();
    expect(
      getNavBadge("sources", { urgentDeadlinesCount: 5, repliesUnread: 5 })
    ).toBeNull();
  });

  it("defaults Always show labels to ON during first-run guide unless explicitly toggled", () => {
    expect(
      resolveShowLabels({ storedPref: null, isFirstRunGuideActive: true })
    ).toBe(true);
    expect(
      resolveShowLabels({ storedPref: null, isFirstRunGuideActive: false })
    ).toBe(false);
    expect(
      resolveShowLabels({ storedPref: "0", isFirstRunGuideActive: true })
    ).toBe(false);
    expect(
      resolveShowLabels({ storedPref: "1", isFirstRunGuideActive: false })
    ).toBe(true);
  });

  it("resolves G-chord keyboard shortcuts case-insensitively", () => {
    expect(resolveChordHref("t")).toBe("/dashboard");
    expect(resolveChordHref("D")).toBe("/dashboard");
    expect(resolveChordHref("p")).toBe("/pipeline");
    expect(resolveChordHref("r")).toBe("/replies");
    expect(resolveChordHref("s")).toBe("/sources");
    expect(resolveChordHref("a")).toBe("/chat");
    expect(resolveChordHref("u")).toBe("/profile");
    expect(resolveChordHref("z")).toBeNull();
  });

  it("maps next onboarding step to the right Journey Dot target and hides when done/dismissed", () => {
    expect(
      resolveJourneyDotTarget({
        progress: { profileReady: false, hasMatches: false, hasSaved: false },
        onboardingCompletedAt: null,
        dismissedLocally: false,
      })
    ).toBe("profile");

    expect(
      resolveJourneyDotTarget({
        progress: { profileReady: true, hasMatches: false, hasSaved: false },
        onboardingCompletedAt: null,
        dismissedLocally: false,
      })
    ).toBe("dashboard");

    expect(
      resolveJourneyDotTarget({
        progress: { profileReady: true, hasMatches: true, hasSaved: false },
        onboardingCompletedAt: null,
        dismissedLocally: false,
      })
    ).toBe("pipeline");

    expect(
      resolveJourneyDotTarget({
        progress: { profileReady: true, hasMatches: true, hasSaved: false },
        onboardingCompletedAt: "2026-12-10T00:00:00Z",
        dismissedLocally: false,
      })
    ).toBeNull();

    expect(
      resolveJourneyDotTarget({
        progress: { profileReady: true, hasMatches: false, hasSaved: false },
        onboardingCompletedAt: null,
        dismissedLocally: true,
      })
    ).toBeNull();
  });
});
