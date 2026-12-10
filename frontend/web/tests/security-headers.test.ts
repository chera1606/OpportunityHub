import { describe, expect, it } from "vitest";
import nextConfig, { buildSecurityHeaders } from "@/next.config";

describe("Next.js security headers", () => {
  it("applies baseline security headers to all routes", async () => {
    expect(typeof nextConfig.headers).toBe("function");
    const rules = await nextConfig.headers!();
    expect(rules).toHaveLength(1);
    expect(rules[0]?.source).toBe("/(.*)");

    const headerMap = new Map(
      rules[0]!.headers.map((entry) => [entry.key, entry.value])
    );
    expect(headerMap.get("X-Frame-Options")).toBe("DENY");
    expect(headerMap.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headerMap.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(headerMap.get("Permissions-Policy")).toBe(
      "camera=(), microphone=(), geolocation=()"
    );
  });

  it("includes HSTS only in production", () => {
    const devKeys = buildSecurityHeaders(false).map((h) => h.key);
    const prodMap = new Map(buildSecurityHeaders(true).map((h) => [h.key, h.value]));

    expect(devKeys).not.toContain("Strict-Transport-Security");
    expect(prodMap.get("Strict-Transport-Security")).toBe(
      "max-age=31536000; includeSubDomains"
    );
  });
});
