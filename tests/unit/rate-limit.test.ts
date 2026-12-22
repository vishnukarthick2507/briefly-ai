import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/server/api";
import {
  checkRateLimit,
  enforceRateLimit,
  resetRateLimits,
} from "@/lib/server/rate-limit";

describe("in-memory rate limit", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("allows requests up to the limit and blocks the next one", () => {
    const rule = { limit: 2, windowMs: 1000 };
    expect(checkRateLimit("user-1:answer", rule, 0).allowed).toBe(true);
    expect(checkRateLimit("user-1:answer", rule, 100).allowed).toBe(true);
    const blocked = checkRateLimit("user-1:answer", rule, 200);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(1);
  });

  it("keeps separate buckets per user and action", () => {
    const rule = { limit: 1, windowMs: 1000 };
    expect(checkRateLimit("user-1:answer", rule, 0).allowed).toBe(true);
    expect(checkRateLimit("user-2:answer", rule, 0).allowed).toBe(true);
    expect(checkRateLimit("user-1:brief", rule, 0).allowed).toBe(true);
    expect(checkRateLimit("user-1:answer", rule, 0).allowed).toBe(false);
  });

  it("resets after the window ends", () => {
    const rule = { limit: 1, windowMs: 1000 };
    expect(checkRateLimit("user-1:answer", rule, 0).allowed).toBe(true);
    expect(checkRateLimit("user-1:answer", rule, 999).allowed).toBe(false);
    expect(checkRateLimit("user-1:answer", rule, 1000).allowed).toBe(true);
  });

  it("throws a safe 429 ApiError with a retry delay", async () => {
    const rule = { limit: 1, windowMs: 60_000 };
    await enforceRateLimit("user-1", "project-analysis", rule);
    try {
      await enforceRateLimit("user-1", "project-analysis", rule);
      throw new Error("expected a rate limit error");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      const apiError = error as ApiError;
      expect(apiError.status).toBe(429);
      expect(apiError.code).toBe("RATE_LIMITED");
      expect(apiError.details).toMatchObject({ retryAfterSeconds: expect.any(Number) });
    }
  });
});
