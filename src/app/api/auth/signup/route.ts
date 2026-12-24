import { ApiError, jsonOk, parseJson, route } from "@/lib/server/api";
import { signupSchema } from "@/lib/workflow/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { appOrigin } from "@/lib/server/auth-helpers";
import {
  AUTH_RATE_LIMITS,
  enforceKeyRateLimit,
  getClientIp,
} from "@/lib/server/rate-limit";

export const POST = route(async (request: Request) => {
  const body = await parseJson(request, signupSchema);
  await enforceKeyRateLimit(`ip:${getClientIp(request)}`, "auth", AUTH_RATE_LIMITS.ip);
  await enforceKeyRateLimit(`account:${body.email}`, "auth", AUTH_RATE_LIMITS.account);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email: body.email,
    password: body.password,
    options: {
      data: { full_name: body.name, phone: body.phone, company: body.company },
      emailRedirectTo: `${appOrigin(request)}/auth/callback?next=/dashboard`,
    },
  });
  if (error || !data.user) {
    throw new ApiError(400, "VALIDATION_ERROR", "We could not create that account. Try signing in instead.");
  }

  return jsonOk(
    {
      user: {
        id: data.user.id,
        name: body.name,
        email: data.user.email ?? body.email,
        phone: body.phone ?? "",
        company: body.company ?? "",
        role: "client",
      },
      needsEmailConfirmation: !data.session,
    },
    201,
  );
});
