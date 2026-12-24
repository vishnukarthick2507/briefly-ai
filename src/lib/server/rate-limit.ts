import { ApiError } from "@/lib/server/api";

/**
 * Shared rate limiting.
 *
 * When Upstash Redis REST credentials are configured, every limit check is an
 * atomic Redis Lua script (INCR + PEXPIRE), so limits are shared across all
 * server instances. Without Redis, local development uses an in-memory store.
 * Production fails closed if Redis is missing or unavailable. It never
 * silently disables rate limiting in production.
 */
export interface RateLimitRule {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  resetAt: number;
}

interface Entry {
  count: number;
  resetAt: number;
}

const localEntries = new Map<string, Entry>();

function envInt(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function rule(prefix: string, fallbackLimit: number, fallbackWindowMs: number): RateLimitRule {
  return {
    limit: envInt(`${prefix}_LIMIT`, fallbackLimit),
    windowMs: envInt(`${prefix}_WINDOW_MS`, fallbackWindowMs),
  };
}

/** Rate limits for AI generation per project. */
export const AI_RATE_LIMITS = {
  projectAnalysis: rule("RATE_LIMIT_AI_PROJECTS", 5, 10 * 60_000),
  answer: rule("RATE_LIMIT_AI_ANSWER", 30, 5 * 60_000),
  brief: rule("RATE_LIMIT_AI_BRIEF", 10, 10 * 60_000),
} as const;

/** Rate limits for project creation and auth. */
export const PROJECT_RATE_LIMITS = {
  projectCreation: rule("RATE_LIMIT_PROJECT_CREATION", 10, 60_000),
  authIp: rule("RATE_LIMIT_AUTH_IP", 20, 15 * 60_000),
  authAccount: rule("RATE_LIMIT_AUTH_ACCOUNT", 10, 15 * 60_000),
} as const;

/** Rate limits for authentication (backwards-compatible alias). */
export const AUTH_RATE_LIMITS = {
  ip: PROJECT_RATE_LIMITS.authIp,
  account: PROJECT_RATE_LIMITS.authAccount,
} as const;

/** Lua script for distributed rate limiting via Upstash Redis. */
const LUA_SCRIPT = `local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("PTTL", KEYS[1])
if ttl < 0 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {current, ttl}`;

/** Returns true if rate limiting should use distributed (Redis) mode. */
function isProduction(): boolean {
  // Vercel preview deployments set NODE_ENV=production but VERCEL_ENV=preview
  // Treat preview as non-production for rate limiting so the demo works.
  return process.env.NODE_ENV === "production" && process.env.VERCEL_ENV !== "preview";
}

/** Returns true if distributed mode is required (production or explicit flag). */
function requireDistributed(): boolean {
  // In Vercel preview, treat as non-production even though NODE_ENV=production
  const isPreview = process.env.VERCEL_ENV === "preview";
  return (!isPreview && process.env.NODE_ENV === "production") || process.env.RATE_LIMIT_REQUIRE_DISTRIBUTED === "1";
}

/** Extracts Upstash Redis REST credentials from environment. */
function redisConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  return url && token ? { url, token } : null;
}

/** Determines fail-closed or fail-open mode for rate limiter outages. */
function unavailableMode(): "fail_closed" | "memory" {
  const configured = process.env.RATE_LIMIT_UNAVAILABLE_MODE;
  if (configured === "fail_closed" || configured === "memory") return configured;
  // In Vercel preview, use memory fallback so the demo doesn't block.
  // Production still fails closed as a security default.
  const isPreview = process.env.VERCEL_ENV === "preview";
  return isPreview ? "memory" : isProduction() ? "fail_closed" : "memory";
}

/** Returns a 503 ApiError when rate limiter is unavailable. */
function unavailable(): ApiError {
  return new ApiError(
    503,
    "SERVICE_UNAVAILABLE",
    "Rate limiting is temporarily unavailable. Please try again shortly.",
  );
}

/** Local in-memory rate limit check. */
export function checkRateLimit(
  key: string,
  ruleValue: RateLimitRule,
  now: number = Date.now(),
): RateLimitResult {
  if (localEntries.size > 2000) {
    for (const [entryKey, entry] of localEntries) {
      if (entry.resetAt <= now) localEntries.delete(entryKey);
    }
  }

  const existing = localEntries.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + ruleValue.windowMs;
    localEntries.set(key, { count: 1, resetAt });
    return {
      allowed: true,
      remaining: Math.max(0, ruleValue.limit - 1),
      retryAfterSeconds: 0,
      resetAt,
    };
  }

  if (existing.count >= ruleValue.limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      resetAt: existing.resetAt,
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, ruleValue.limit - existing.count),
    retryAfterSeconds: 0,
    resetAt: existing.resetAt,
  };
}

/** Redis-backed distributed rate limit check. */
async function redisCheck(
  redis: { url: string; token: string },
  key: string,
  ruleValue: RateLimitRule,
  now: number,
): Promise<RateLimitResult> {
  const timeoutMs = envInt("RATE_LIMIT_TIMEOUT_MS", 3000);
  const response = await fetch(`${redis.url.replace(/\/$/, "")}/`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${redis.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(["EVAL", LUA_SCRIPT, 1, key, String(ruleValue.windowMs)]),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!response.ok) {
    let detail = "";
    try {
      detail = (await response.text()).slice(0, 100);
    } catch {
      // Ignore body read errors.
    }
    throw new Error(
      `Redis rate limit request failed with HTTP ${response.status}${detail ? `: ${detail}` : ""}`,
    );
  }
  const body = (await response.json()) as { result?: unknown; error?: unknown };
  if (body.error) throw new Error("Redis rate limit script failed");
  const result = body.result;
  if (!Array.isArray(result) || result.length < 2) {
    throw new Error("Redis rate limit response was invalid");
  }
  const count = Number(result[0]);
  const ttlMs = Number(result[1]);
  if (!Number.isFinite(count) || !Number.isFinite(ttlMs)) {
    throw new Error("Redis rate limit result was not numeric");
  }
  const safeTtl = Math.max(1, ttlMs);
  return {
    allowed: count <= ruleValue.limit,
    remaining: Math.max(0, ruleValue.limit - count),
    retryAfterSeconds: count > ruleValue.limit ? Math.max(1, Math.ceil(safeTtl / 1000)) : 0,
    resetAt: now + safeTtl,
  };
}

/** Enforces distributed or local rate limit and throws ApiError(429) if blocked. */
export async function enforceKeyRateLimit(
  subject: string,
  bucket: string,
  ruleValue: RateLimitRule,
): Promise<void> {
  const result = await checkDistributedRateLimit(
    `briefly:rl:${bucket}:${subject}`,
    ruleValue,
  );
  if (!result.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      `Too many requests. Try again in ${result.retryAfterSeconds} seconds.`,
      { retryAfterSeconds: result.retryAfterSeconds },
    );
  }
}

/** Enforces rate limit for a user (and optional IP). */
export async function enforceRateLimit(
  userId: string,
  bucket: string,
  ruleValue: RateLimitRule,
  options?: { ip?: string | null },
): Promise<void> {
  await enforceKeyRateLimit(`user:${userId}`, bucket, ruleValue);
  if (options?.ip) {
    await enforceKeyRateLimit(`ip:${options.ip}`, bucket, {
      limit: Math.max(ruleValue.limit * 3, ruleValue.limit + 5),
      windowMs: ruleValue.windowMs,
    });
  }
}

/** Extracts client IP from request headers. */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/** Clears all in-memory rate limit entries. */
export function resetRateLimits(): void {
  localEntries.clear();
}

/** Distributed rate limit check with fallback to local memory. */
export async function checkDistributedRateLimit(
  key: string,
  ruleValue: RateLimitRule,
  now: number = Date.now(),
): Promise<RateLimitResult> {
  const redis = redisConfig();
  if (!redis) {
    if (requireDistributed()) {
      throw unavailable();
    }
    return checkRateLimit(key, ruleValue, now);
  }
  try {
    return await redisCheck(redis, key, ruleValue, now);
  } catch (error) {
    console.error(
      JSON.stringify({
        scope: "rate-limit",
        error: "redis_unavailable",
        action: unavailableMode(),
        message: error instanceof Error ? error.message.slice(0, 200) : "unknown",
      }),
    );
    if (unavailableMode() === "memory" && !requireDistributed()) {
      return checkRateLimit(key, ruleValue, now);
    }
    throw unavailable();
  }
}