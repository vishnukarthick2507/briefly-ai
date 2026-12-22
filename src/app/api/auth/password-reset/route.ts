import { z } from "zod";
import { jsonOk, parseJson, route } from "@/lib/server/api";
import { emailSchema } from "@/lib/workflow/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { appOrigin } from "@/lib/server/auth-helpers";
import {
  AUTH_RATE_LIMITS,
  enforceKeyRateLimit,
  getClientIp,
} from "@/lib/server/rate-limit";

const resetSchema = z.object({ email: emailSchema });

export const POST = route(async (request: Request) => {
  const body = await parseJson(request, resetSchema);
  await enforceKeyRateLimit(`ip:${getClientIp(request)}`, "auth_reset", AUTH_RATE_LIMITS.ip);
  await enforceKeyRateLimit(`account:${body.email}`, "auth_reset", AUTH_RATE_LIMITS.account);
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.resetPasswordForEmail(body.email, {
      redirectTo: `${appOrigin(request)}/auth/callback?next=/account/update-password`,
    });
  } catch {
    // Return a generic response so account existence is not disclosed.
  }
  return jsonOk({
    message: "If that email has an account, a password reset link has been requested.",
  });
});
