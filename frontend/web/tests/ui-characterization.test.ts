import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildDashboardQueryString,
  parseFiltersFromQuery,
} from "@/lib/dashboard-mappers";
import {
  describeToolPlain,
  formatFriendlyChatError,
} from "@/components/chat/chat-helpers";
import {
  splitMarkdownBlocks,
  stabilizeStreamingMarkdown,
} from "@/components/chat/markdown-renderer";
import { BrowserApiError } from "@/lib/api-browser";

const WEB_ROOT = path.resolve(__dirname, "..");

describe("Dashboard & Chat characterization tests", () => {
  it("preserves Dashboard URL query-param state round-trip including selection", () => {
    const params = new URLSearchParams(
      "mode=explore_all&kpi=CLOSING_SOON&q=Amharic+NLP&remote=1&sort=deadline&sel=opp-42"
    );
    const parsed = parseFiltersFromQuery(params);

    expect(parsed.filters.mode).toBe("explore_all");
    expect(parsed.filters.kpi).toBe("CLOSING_SOON");
    expect(parsed.filters.search).toBe("Amharic NLP");
    expect(parsed.filters.remoteOnly).toBe(true);
    expect(parsed.filters.sort).toBe("deadline");
    expect(parsed.selectedId).toBe("opp-42");

    const rebuilt = buildDashboardQueryString(
      parsed.filters,
      parsed.selectedId,
      "inspector"
    );
    const reparsed = parseFiltersFromQuery(
      new URLSearchParams(rebuilt.replace(/^\?/, ""))
    );
    expect(reparsed.filters).toEqual(parsed.filters);
    expect(reparsed.selectedId).toBe("opp-42");
  });

  it("formats chat tool descriptions and friendly errors consistently", () => {
    expect(describeToolPlain("search_opportunities")).toBe(
      "Searched your indexed opportunities"
    );
    expect(describeToolPlain("unknown_tool_xyz")).toBe("unknown tool xyz");

    const apiErr = new BrowserApiError(500, "Service down");
    expect(formatFriendlyChatError(apiErr)).toContain(
      "AI advisor couldn't respond"
    );

    const injErr = new BrowserApiError(400, "Blocked", "prompt_injection");
    expect(formatFriendlyChatError(injErr)).toContain(
      "system instruction override"
    );

    const netErr = new Error("Failed to fetch");
    expect(formatFriendlyChatError(netErr)).toContain(
      "Could not reach the AI advisor"
    );
  });

  it("handles Amharic text, wide tables, and long code blocks in markdown splitter", () => {
    const amharicAndTable = [
      "## የሥራ ዕድሎች (Opportunities)",
      "",
      "| Role | Organization | Deadline | Link |",
      "| --- | --- | --- | --- |",
      "| Backend Intern | Chapa | 2026-12-20 | https://example.com/very/long/url/without/spaces/for/testing |",
      "",
      "```python",
      "def very_long_function_name_for_horizontal_scroll_check(parameter_one, parameter_two):",
      "    return parameter_one + parameter_two",
      "```",
    ].join("\n");

    const blocks = splitMarkdownBlocks(amharicAndTable);
    expect(blocks.length).toBeGreaterThanOrEqual(3);
    expect(stabilizeStreamingMarkdown(amharicAndTable)).toContain("Chapa");
  });

  it("enforces 8px spacing tokens and avoids 100vh in upgraded shell, dashboard, and chat", () => {
    const globalsCss = fs.readFileSync(
      path.join(WEB_ROOT, "app/globals.css"),
      "utf8"
    );
    for (const token of [
      "--space-1: 4px",
      "--space-2: 8px",
      "--space-3: 12px",
      "--space-4: 16px",
      "--space-6: 24px",
      "--space-8: 32px",
      "--space-12: 48px",
      "--space-16: 64px",
      "--shadow-overlay:",
    ]) {
      expect(globalsCss).toContain(token);
    }

    for (const relPath of [
      "components/app-nav.tsx",
      "components/discovery-workspace.tsx",
      "components/chat-workspace.tsx",
      "components/ui/drawer.tsx",
    ]) {
      const src = fs.readFileSync(path.join(WEB_ROOT, relPath), "utf8");
      expect(src).not.toMatch(/\bh-screen\b|\bmin-h-screen\b|100vh/);
    }
  });
});
