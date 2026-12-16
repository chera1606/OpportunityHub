import { beforeEach, describe, expect, it } from "vitest";
import { RateLimitError, errorResponse } from "@/lib/http";
import {
  SlidingWindowRateLimiter,
  defaultRateLimiter,
  enforceAiRateLimit,
  enforceAuthRateLimit,
  enforceRateLimit,
  getClientIp,
} from "@/lib/security/rate-limiter";

describe("SlidingWindowRateLimiter", () => {
  beforeEach(() => {
    defaultRateLimiter.reset();
  });

  it("allows requests up to the limit and blocks the next one with retryAfterSeconds", () => {
    const limiter = new SlidingWindowRateLimiter();
    const t0 = 1_000_000;

    expect(limiter.check("auth:1.2.3.4", 2, 60_000, t0)).toMatchObject({
      allowed: true,
      remaining: 1,
    });
    expect(limiter.check("auth:1.2.3.4", 2, 60_000, t0 + 1000)).toMatchObject({
      allowed: true,
      remaining: 0,
    });

    const blocked = limiter.check("auth:1.2.3.4", 2, 60_000, t0 + 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(58);
  });

  it("resets capacity after the sliding window passes", () => {
    const limiter = new SlidingWindowRateLimiter();
    const t0 = 1_000_000;

    limiter.check("ai:u1", 1, 60_000, t0);
    expect(limiter.check("ai:u1", 1, 60_000, t0 + 10_000).allowed).toBe(false);
    expect(limiter.check("ai:u1", 1, 60_000, t0 + 60_001).allowed).toBe(true);
  });

  it("isolates limits per user/IP key", () => {
    enforceAiRateLimit("user-a", "heavy", "collect");
    for (let i = 0; i < 9; i++) {
      enforceAiRateLimit("user-a", "heavy", "collect");
    }

    expect(() => enforceAiRateLimit("user-a", "heavy", "collect")).toThrow(
      RateLimitError
    );
    expect(() => enforceAiRateLimit("user-b", "heavy", "collect")).not.toThrow();
  });

  it("maps RateLimitError to HTTP 429 with Retry-After and X-RateLimit headers", async () => {
    const req = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" },
    });
    expect(getClientIp(req)).toBe("203.0.113.5");

    for (let i = 0; i < 10; i++) {
      enforceAuthRateLimit(req, "login");
    }

    let caught: unknown;
    try {
      enforceAuthRateLimit(req, "login");
    } catch (err) {
      caught = err;
    }

    const res = errorResponse(caught);
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(res.headers.get("X-RateLimit-Limit")).toBe("10");
    expect(res.headers.get("X-RateLimit-Remaining")).toBe("0");

    const body = (await res.json()) as { code?: string };
    expect(body.code).toBe("RATE_LIMITED");
  });

  it("supports custom limiter instances via enforceRateLimit", () => {
    const custom = new SlidingWindowRateLimiter();
    enforceRateLimit({
      bucket: "test",
      key: "k1",
      limit: 1,
      windowMs: 5000,
      limiter: custom,
    });
    expect(() =>
      enforceRateLimit({
        bucket: "test",
        key: "k1",
        limit: 1,
        windowMs: 5000,
        limiter: custom,
      })
    ).toThrow(RateLimitError);
  });
});
