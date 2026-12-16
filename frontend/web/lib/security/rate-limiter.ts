import { RateLimitError } from "@/lib/http";

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  limit: number;
}

const MAX_BUCKETS_BEFORE_PRUNE = 1000;

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private opsSincePrune = 0;

  check(
    key: string,
    limit: number,
    windowMs: number,
    nowMs: number = Date.now()
  ): RateLimitDecision {
    this.opsSincePrune += 1;
    if (this.opsSincePrune >= 100 || this.buckets.size > MAX_BUCKETS_BEFORE_PRUNE) {
      this.prune(windowMs, nowMs);
    }

    const cutoff = nowMs - windowMs;
    const timestamps = this.buckets.get(key) ?? [];
    const active = timestamps.filter((ts) => ts > cutoff);

    if (active.length >= limit) {
      this.buckets.set(key, active);
      const oldestActive = active[0] ?? nowMs;
      const retryAfterMs = Math.max(1000, oldestActive + windowMs - nowMs);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        limit,
      };
    }

    active.push(nowMs);
    this.buckets.set(key, active);
    return {
      allowed: true,
      remaining: Math.max(0, limit - active.length),
      retryAfterSeconds: 0,
      limit,
    };
  }

  private prune(windowMs: number, nowMs: number): void {
    this.opsSincePrune = 0;
    const cutoff = nowMs - windowMs;
    for (const [key, timestamps] of this.buckets.entries()) {
      const active = timestamps.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, active);
      }
    }
  }

  reset(): void {
    this.buckets.clear();
    this.opsSincePrune = 0;
  }
}

export const defaultRateLimiter = new SlidingWindowRateLimiter();

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}

export function enforceRateLimit(options: {
  bucket: string;
  key: string;
  limit: number;
  windowMs: number;
  message?: string;
  limiter?: SlidingWindowRateLimiter;
}): void {
  const limiter = options.limiter ?? defaultRateLimiter;
  const fullKey = `${options.bucket}:${options.key}`;
  const decision = limiter.check(fullKey, options.limit, options.windowMs);
  if (!decision.allowed) {
    throw new RateLimitError(
      options.message ??
        `Too many requests. Please wait ${decision.retryAfterSeconds} seconds and try again.`,
      decision.retryAfterSeconds,
      decision.limit
    );
  }
}

export function enforceAuthRateLimit(
  request: Request,
  action: "login" | "register"
): void {
  enforceRateLimit({
    bucket: `auth:${action}`,
    key: getClientIp(request),
    limit: 10,
    windowMs: 60_000,
    message: "Too many authentication attempts. Please wait a minute and try again.",
  });
}

export function enforceAiRateLimit(
  userId: string,
  tier: "heavy" | "standard",
  routeKey: string
): void {
  const limit = tier === "heavy" ? 10 : 20;
  enforceRateLimit({
    bucket: `ai:${routeKey}`,
    key: userId,
    limit,
    windowMs: 60_000,
    message: "AI request rate limit reached. Please wait a moment before trying again.",
  });
}
