import { describe, expect, it } from "vitest";
import {
  ROLE_SUGGESTIONS,
  SKILL_SUGGESTIONS,
  matchSuggestions,
} from "@/lib/profile-suggestions";

describe("profile-suggestions", () => {
  it("suggests skills starting with a prefix like py -> Python", () => {
    const res = matchSuggestions("py", SKILL_SUGGESTIONS);
    expect(res[0]).toBe("Python");
    expect(res).toContain("PyTorch");
  });

  it("suggests Python even for partial or misspelled inputs like pytho and pyhton", () => {
    expect(matchSuggestions("pytho", SKILL_SUGGESTIONS)[0]).toBe("Python");
    expect(matchSuggestions("pyhton", SKILL_SUGGESTIONS)[0]).toBe("Python");
    expect(matchSuggestions("javascrpt", SKILL_SUGGESTIONS)[0]).toBe("JavaScript");
    expect(matchSuggestions("figam", SKILL_SUGGESTIONS)[0]).toBe("Figma");
  });

  it("excludes already-selected skills case-insensitively", () => {
    const res = matchSuggestions("py", SKILL_SUGGESTIONS, {
      exclude: ["python"],
    });
    expect(res).not.toContain("Python");
    expect(res[0]).toBe("PyTorch");
  });

  it("suggests roles on empty query when showOnEmpty is true, and filters when typing", () => {
    const emptyRes = matchSuggestions("", ROLE_SUGGESTIONS, { showOnEmpty: true });
    expect(emptyRes.length).toBeGreaterThan(0);

    const hiddenRes = matchSuggestions("", SKILL_SUGGESTIONS, { showOnEmpty: false });
    expect(hiddenRes).toEqual([]);

    const videoRes = matchSuggestions("vide", ROLE_SUGGESTIONS);
    expect(videoRes[0]).toBe("Video Editor");
  });
});
