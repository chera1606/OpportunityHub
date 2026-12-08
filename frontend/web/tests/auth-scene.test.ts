import { describe, expect, it } from "vitest";
import {
  LOGIN_SCENE_HIGHLIGHTS,
  LOGIN_SCENE_POST,
  SCENE_TIMINGS,
  buildSignupCardState,
  getNoteDelayMs,
  getStampDelayMs,
} from "@/lib/auth/auth-scene-data";

describe("auth-scene-data", () => {
  it("defines 3 valid login highlights matching segments in the 7-line post", () => {
    expect(LOGIN_SCENE_HIGHLIGHTS.map((h) => h.badgeNumber)).toEqual([1, 2, 3]);
    const ids = new Set(LOGIN_SCENE_HIGHLIGHTS.map((h) => h.id));
    for (const seg of LOGIN_SCENE_POST) {
      if (seg.highlightId) {
        expect(ids.has(seg.highlightId)).toBe(true);
      }
    }
  });

  it("computes the login motion timeline under 5 seconds", () => {
    expect(SCENE_TIMINGS.highlightDelaysMs).toEqual([600, 1200, 1800]);
    expect(getNoteDelayMs(0)).toBe(800);
    expect(getNoteDelayMs(1)).toBe(1400);
    expect(getNoteDelayMs(2)).toBe(2000);
    expect(getStampDelayMs()).toBe(2500);
    expect(getStampDelayMs()).toBeLessThan(5000);
  });

  it("maps sign-up fields to Profile Card state and gates READY TO MATCH on all 3", () => {
    expect(buildSignupCardState("", "", "")).toEqual({
      candidate: null,
      targetRole: null,
      graduationYear: null,
      isReadyToMatch: false,
    });

    expect(buildSignupCardState("Abebe", "Backend Intern", "   ")).toEqual({
      candidate: "Abebe",
      targetRole: "Backend Intern",
      graduationYear: null,
      isReadyToMatch: false,
    });

    expect(
      buildSignupCardState("  Abebe Bikila ", " Backend Intern ", " 2028 ")
    ).toEqual({
      candidate: "Abebe Bikila",
      targetRole: "Backend Intern",
      graduationYear: "2028",
      isReadyToMatch: true,
    });
  });
});
