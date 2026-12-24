import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/server/api";
import {
  checkDistributedRateLimit,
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

describe("distributed rate limit", () => {
  beforeEach(() => {
    resetRateLimits();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("throws unavailable when Redis is missing in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    await expect(
      checkDistributedRateLimit("test-key", { limit: 10, windowMs: 60000 }),
    ).rejects.toThrow(ApiError);
  });

  it("uses Redis when credentials are present", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://test.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ result: [1, 60000] }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const result = await checkDistributedRateLimit("test-key", { limit: 10, windowMs: 60000 });
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(9);

    expect(mockFetch).toHaveBeenCalledOnce();
    const [url, options] = mockFetch.mock.calls[0];
    expect(url).toBe("https://test.upstash.io/");
    expect(options.method).toBe("POST");
    expect(options.headers.Authorization).toBe("Bearer test-token");
    expect(options.headers["Content-Type"]).toBe("application/json");

    const body = JSON.parse(options.body);
    expect(body[0]).toBe("EVAL");
    expect(body[2]).toBe(1);
  });

  it("throws unavailable on HTTP 403", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://test.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");

    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      text: async () => "NOPERM no permissions",
    });
    vi.stubGlobal("fetch", mockFetch);

    await expect(
      checkDistributedRateLimit("test-key", { limit: 10, windowMs: 60000 }),
    ).rejects.toThrow(ApiError);
  });

  it("normalizes URL with trailing slash", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://test.upstash.io/");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ result: [1, 60000] }),
    });
    vi.stubGlobal("fetch", mockFetch);

    await checkDistributedRateLimit("test-key", { limit: 10, windowMs: 60000 });

    const [url] = mockFetch.mock.calls[0];
    expect(url).toBe("https://test.upstash.io/");
  });

  it("trims whitespace from env vars", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "  https://test.upstash.io  ");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "  test-token  ");

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ result: [1, 60000] }),
    });
    vi.stubGlobal("fetch", mockFetch);

    await checkDistributedRateLimit("test-key", { limit: 10, windowMs: 60000 });

    const [url, options] = mockFetch.mock.calls[0];
    expect(url).toBe("https://test.upstash.io/");
    expect(options.headers.Authorization).toBe("Bearer test-token");
  });

  it("blocks when count exceeds limit", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://test.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ result: [11, 30000] }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const result = await checkDistributedRateLimit("test-key", { limit: 10, windowMs: 60000 });
    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
    expect(result.retryAfterSeconds).toBe(30);
  });

  it("uses memory fallback in development when Redis is missing", async () => {
    vi.stubEnv("NODE_ENV", "development");
    delete process.env.VERCEL_ENV;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    const result = await checkDistributedRateLimit("test-key", { limit: 10, windowMs: 60000 });
    expect(result.allowed).toBe(true);
  });
});
