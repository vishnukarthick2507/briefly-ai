# Client Portal Rate Limiting Investigation Report

## 1. Error Source
- **File**: `/c/Users/Admin/Documents/briefly-ai/src/lib/server/rate-limit.ts`
- **Function**: `unavailable()` (line ~234)
- **Message**: Creates a 503 ApiError with the exact message: `"Rate limiting is temporarily unavailable. Please try again shortly."`

## 2. Complete Client Login Flow
User → POST `/api/auth/login` → 
`enforceKeyRateLimit(`ip:${getClientIp(request)}`, "auth", AUTH_RATE_LIMITS.ip)` → 
`checkDistributedRateLimit()` → 
`redisConfig()` → checks for `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` env vars → 
If Redis credentials **missing**: 
  - `requireDistributed()` returns `true` (production without preview flag) → **throws `unavailable()` → 503 error**
  - `requireDistributed()` returns `false` → falls back to local in-memory rate limit

## 3. Rate-Limiting Provider/Implementation
- **Primary**: Upstash Redis REST (distributed mode)
- **Fallback**: Local in-memory store (when Redis credentials missing and `requireDistributed()` is false)
- **Configuration logic**:
  - `isProduction()`: Returns `true` when `NODE_ENV === "production"` AND `VERCEL_ENV !== "preview"`
  - `requireDistributed()`: Returns `true` when `(not preview AND NODE_ENV===production)` OR `RATE_LIMIT_REQUIRE_DISTRIBUTED=== "1"`
  - `redisConfig()`: Returns `{url, token}` only when both `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set

## 4. Production Configuration Expectations
- **Expected service**: Upstash Redis REST
- **Required env vars**: 
  - `UPSTASH_REDIS_REST_URL` 
  - `UPSTASH_REDIS_REST_TOKEN`
- **.env.example** shows only `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GEMINI_API_KEY` — **no Upstash vars**
- **.env.local** is blocked but likely missing the Upstash vars

## 5. Environment Variable Safety Check
- `redisConfig()` accesses `process.env.UPSTASH_REDIS_REST_URL` and `process.env.UPSTASH_REDIS_REST_TOKEN` directly
- Returns `null` if either is missing (does not throw)
- When `redis` is `null` in `checkDistributedRateLimit()`:
  - If `requireDistributed()` → throws `unavailable()` (503)
  - If not distributed → falls back to local memory check

## 6. Vercel Production Function Logs
- No direct Vercel logs accessible in this environment
- Error message `"Rate limiting is temporarily unavailable. Please try again shortly."` is the smoking gun — it comes from the `unavailable()` function in rate-limit.ts

## 7. Root Cause Determination
**Missing production environment variables**: The production Vercel deployment is missing `UPSTASH_REDIS_REST_URL` and/or `UPSTASH_REDIS_REST_TOKEN`. Since `requireDistributed()` returns `true` in production (NODE_ENV=production, VERCEL_ENV≠preview), the code attempts distributed rate limiting, finds no Redis config, and throws the 503 error.

This is an **API route / environment configuration issue**, not a code bug. The login flow itself is correct; the rate limiter fails closed when Redis is unavailable in production.

### Verification of other affected flows:
- **Admin login**: Uses same `enforceKeyRateLimit` → same issue
- **Registration**: Uses same `enforceKeyRateLimit` → same issue  
- **Resend verification**: Uses same `enforceKeyRateLimit` → same issue
- **Password reset**: Uses same `enforceKeyRateLimit` → same issue

## 8. Corrective Action
**Add the required Upstash Redis REST environment variables to the production deployment**:

1. Add these to Vercel project settings (or `.env.production`):
   - `UPSTASH_REDIS_REST_URL`
   - `UPSTASH_REDIS_REST_TOKEN`

2. Or, if Upstash is not desired, configure rate limiting to use local memory mode:
   - Set `RATE_LIMIT_UNAVAILABLE_MODE=memory` in production env
   - Or set `RATE_LIMIT_REQUIRE_DISTRIBUTED=0` or remove it

**Note**: Do not disable rate limiting entirely — the `unavailableMode()` defaults to `fail_closed` in production for security. The correct fix is to provide the Redis credentials.

## Verification Steps (safe, no code changes needed)
1. Go to Vercel dashboard → Settings → Environment Variables
2. Add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` with valid Upstash Redis REST credentials
3. Redeploy or trigger a new deployment
4. Test Client Portal login — the 503 rate limiting error should disappear
5. Verify admin login, registration, resend verification, and password reset also work

## Conclusion
- **Root cause**: Missing `UPSTASH_REDIS_REST_URL` and/or `UPSTASH_REDIS_REST_TOKEN` environment variables in production
- **Issue type**: API route environment configuration (not a code bug)
- **Code change needed**: No — only environment variable configuration
- **Safe verification**: Add env vars and redeploy; all auth flows should then work