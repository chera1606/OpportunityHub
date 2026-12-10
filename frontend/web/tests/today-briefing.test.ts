import { describe, expect, it } from "vitest";
import {
  buildSetupJourneySteps,
  selectNextBestAction,
  type TodayBriefingInput,
} from "@/lib/today-briefing";

const BASE_INPUT: TodayBriefingInput = {
  hasCoreProfile: true,
  hasCvOrExperience: true,
  pendingCvCount: 0,
  activeSourcesCount: 2,
  matchesCount: 5,
  savedCount: 2,
  readyCount: 0,
  urgentDeadlines: [],
};

describe("today-briefing", () => {
  it("prioritizes incomplete core profile first", () => {
    const action = selectNextBestAction({
      ...BASE_INPUT,
      hasCoreProfile: false,
      pendingCvCount: 2,
      activeSourcesCount: 0,
    });
    expect(action.id).toBe("complete_profile");
    expect(action.href).toBe("/profile");
  });

  it("prioritizes pending CV review over sources and matches", () => {
    const action = selectNextBestAction({
      ...BASE_INPUT,
      pendingCvCount: 3,
      activeSourcesCount: 0,
    });
    expect(action.id).toBe("review_cv");
    expect(action.href).toBe("/profile?tab=documents");
  });

  it("prioritizes enabling sources when zero active", () => {
    const action = selectNextBestAction({
      ...BASE_INPUT,
      activeSourcesCount: 0,
    });
    expect(action.id).toBe("enable_sources");
    expect(action.href).toBe("/sources");
  });

  it("prioritizes urgent deadlines over ready applications and general discovery", () => {
    const action = selectNextBestAction({
      ...BASE_INPUT,
      readyCount: 2,
      urgentDeadlines: [
        {
          id: "opp-1",
          title: "Backend Intern",
          organization: "Chapa",
          deadline: "2026-12-12",
          daysLeft: 2,
          urgency: "urgent",
          status: "Discovered",
        },
      ],
    });
    expect(action.id).toBe("urgent_deadline");
    expect(action.href).toBe("/pipeline?open=opp-1");
  });

  it("prompts to run first match when matchesCount is 0", () => {
    const action = selectNextBestAction({
      ...BASE_INPUT,
      matchesCount: 0,
    });
    expect(action.id).toBe("find_matches");
    expect(action.href).toBe("/dashboard");
  });

  it("prompts to submit ready applications when no urgent deadlines exist", () => {
    const action = selectNextBestAction({
      ...BASE_INPUT,
      readyCount: 2,
    });
    expect(action.id).toBe("submit_ready");
    expect(action.href).toBe("/pipeline?kpi=ready");
  });

  it("builds 4 setup journey steps reflecting completion state", () => {
    const steps = buildSetupJourneySteps({
      ...BASE_INPUT,
      matchesCount: 0,
      savedCount: 0,
    });
    expect(steps).toHaveLength(4);
    expect(steps.map((s) => s.done)).toEqual([true, true, false, false]);
  });
});
