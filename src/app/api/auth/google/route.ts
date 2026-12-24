import { ApiError, jsonOk, route } from "@/lib/server/api";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { appOrigin, safeNextPath } from "@/lib/server/auth-helpers";
import {
  AUTH_RATE_LIMITS,
  enforceKeyRateLimit,
  getClientIp,
} from "@/lib/server/rate-limit";

const NOT_CONFIGURED_MESSAGE =
  "Google sign-in is not configured. Use email and password to continue.";

/** Reads the public provider list from Supabase Auth so disabled providers fail clearly. */
async function googleProviderEnabled(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return false;
  try {
    const response = await fetch(`${url.replace(/\/$/, "")}/auth/v1/settings`, {
      headers: { apikey: key },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return false;
    const settings = (await response.json()) as {
      external?: Record<string, unknown>;
    };
    return settings.external?.google === true;
  } catch {
    return false;
  }
}

export const GET = route(async (request: Request) => {
  await enforceKeyRateLimit(`ip:${getClientIp(request)}`, "oauth", AUTH_RATE_LIMITS.ip);
  const url = new URL(request.url);
  const next = safeNextPath(url.searchParams.get("next"));

  if (!(await googleProviderEnabled())) {
    throw new ApiError(503, "CONFIGURATION_ERROR", NOT_CONFIGURED_MESSAGE);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${appOrigin(request)}/auth/callback?next=${encodeURIComponent(next)}`,
      skipBrowserRedirect: true,
    },
  });
  if (error || !data.url) {
    throw new ApiError(503, "CONFIGURATION_ERROR", NOT_CONFIGURED_MESSAGE);
  }
  return jsonOk({ url: data.url });
});
