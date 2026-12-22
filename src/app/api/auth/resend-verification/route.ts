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

const resendSchema = z.object({ email: emailSchema });

export const POST = route(async (request: Request) => {
  const body = await parseJson(request, resendSchema);
  await enforceKeyRateLimit(`ip:${getClientIp(request)}`, "auth_resend", AUTH_RATE_LIMITS.ip);
  await enforceKeyRateLimit(`account:${body.email}`, "auth_resend", AUTH_RATE_LIMITS.account);
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.resend({
      type: "signup",
      email: body.email,
      options: { emailRedirectTo: `${appOrigin(request)}/auth/callback?next=/dashboard` },
    });
  } catch {
    // Do not reveal whether an account exists.
  }
  return jsonOk({
    message: "If that account needs verification, a new email has been requested.",
  });
});
