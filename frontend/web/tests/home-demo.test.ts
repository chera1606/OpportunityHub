import { describe, expect, it } from "vitest";
import {
  FAQ_ITEMS,
  SCATTER_FRAGMENTS,
  SORTED_OPPORTUNITY_ROWS,
  STORY_BEATS,
  VERDICT_SAMPLES,
  computeScrollProgress,
  getNavPrimaryAction,
  getNextRevealCount,
  getVerdictSample,
} from "@/lib/home-demo-data";

describe("home-demo-data", () => {
  it("provides 3 valid verdict samples with matching highlight references", () => {
    expect(VERDICT_SAMPLES.map((s) => s.id)).toEqual([
      "job",
      "scholarship",
      "trap",
    ]);

    for (const sample of VERDICT_SAMPLES) {
      const highlightIds = new Set(sample.highlights.map((h) => h.id));
      for (const seg of sample.segments) {
        if (seg.highlightId) {
          expect(highlightIds.has(seg.highlightId)).toBe(true);
        }
      }
      expect(sample.verdict.stamp.length).toBeGreaterThan(0);
    }
  });

  it("retrieves samples by id and falls back to the first sample", () => {
    expect(getVerdictSample("trap").id).toBe("trap");
    expect(getVerdictSample("scholarship").id).toBe("scholarship");
    expect(getVerdictSample("job").id).toBe("job");
  });

  it("advances reveal state step-by-step and clamps at verdict completion", () => {
    expect(getNextRevealCount(0, 3)).toBe(1);
    expect(getNextRevealCount(1, 3)).toBe(2);
    expect(getNextRevealCount(3, 3)).toBe(4);
    expect(getNextRevealCount(4, 3)).toBe(4);
  });

  it("switches primary nav action based on authentication state", () => {
    expect(getNavPrimaryAction(false)).toEqual({
      href: "/login",
      label: "Get started",
    });
    expect(getNavPrimaryAction(true)).toEqual({
      href: "/dashboard",
      label: "Open dashboard",
    });
  });

  it("maps scroll progress cleanly and clamps to [0, 1]", () => {
    expect(computeScrollProgress(-100, 800)).toBe(0);
    expect(computeScrollProgress(0, 800)).toBe(0);
    expect(computeScrollProgress(400, 800)).toBe(0.5);
    expect(computeScrollProgress(800, 800)).toBe(1);
    expect(computeScrollProgress(1200, 800)).toBe(1);
    expect(computeScrollProgress(100, 0)).toBe(1);
  });

  it("defines 14 seeded scatter fragments, 6 sorted rows, 7 beats, and 6 FAQs", () => {
    expect(SCATTER_FRAGMENTS.length).toBe(14);
    for (const frag of SCATTER_FRAGMENTS) {
      expect(frag.seedRotate).toBeGreaterThanOrEqual(-6);
      expect(frag.seedRotate).toBeLessThanOrEqual(6);
    }
    expect(SORTED_OPPORTUNITY_ROWS.length).toBe(6);
    expect(STORY_BEATS.map((b) => b.letter)).toEqual([
      "01",
      "02",
      "03",
      "04",
      "05",
      "06",
      "07",
    ]);
    expect(STORY_BEATS[5].comingSoon).toBeUndefined();
    expect(FAQ_ITEMS.length).toBe(6);
  });
});
