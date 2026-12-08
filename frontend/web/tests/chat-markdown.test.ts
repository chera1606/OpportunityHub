import { describe, expect, it } from "vitest";
import {
  sanitizeMarkdownUrl,
  splitMarkdownBlocks,
  stabilizeStreamingMarkdown,
} from "@/components/chat/markdown-renderer";

describe("chat markdown helpers", () => {
  it("sanitizes unsafe protocols while allowing http, https, mailto, and relative paths", () => {
    expect(sanitizeMarkdownUrl("https://example.com/job/1")).toBe("https://example.com/job/1");
    expect(sanitizeMarkdownUrl("http://localhost:3000/dashboard")).toBe("http://localhost:3000/dashboard");
    expect(sanitizeMarkdownUrl("mailto:jobs@example.com")).toBe("mailto:jobs@example.com");
    expect(sanitizeMarkdownUrl("/dashboard?selected=1")).toBe("/dashboard?selected=1");

    expect(sanitizeMarkdownUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeMarkdownUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeMarkdownUrl("//evil.example.com/phish")).toBeNull();
  });

  it("splits completed markdown blocks cleanly and closes unclosed fences while streaming", () => {
    const blocks = splitMarkdownBlocks("First paragraph\n\nSecond paragraph\nStill active");
    expect(blocks).toHaveLength(2);

    const stabilizedFence = stabilizeStreamingMarkdown("```ts\nconst x = 1;");
    expect(stabilizedFence).toBe("```ts\nconst x = 1;\n```");

    const stabilizedBold = stabilizeStreamingMarkdown("Matching **");
    expect(stabilizedBold).toBe("Matching ");
  });
});
