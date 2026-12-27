import { NextResponse } from "next/server";
import { ApiError, jsonOk, parseJson, requireUser, route } from "@/lib/server/api";
import { loginSchema } from "@/lib/workflow/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  AUTH_RATE_LIMITS,
  enforceKeyRateLimit,
  getClientIp,
} from "@/lib/server/rate-limit";

export const POST = route(async (request: Request) => {
  const body = await parseJson(request, loginSchema);
  await enforceKeyRateLimit(`ip:${getClientIp(request)}`, "auth", AUTH_RATE_LIMITS.ip);
  await enforceKeyRateLimit(`account:${body.email}`, "auth", AUTH_RATE_LIMITS.account);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: body.email,
    password: body.password,
  });
  if (error || !data.user) {
    const unverified = /confirm|verify/i.test(error?.message ?? "");
    throw new ApiError(
      unverified ? 403 : 401,
      unverified ? "FORBIDDEN" : "UNAUTHENTICATED",
      unverified
        ? "Confirm your email address before signing in."
        : "Email or password is incorrect.",
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, email")
    .eq("id", data.user.id)
    .maybeSingle();

  // Customers do not use accounts. This endpoint exists only for admins.
  if (profile?.role !== "admin") {
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    throw new ApiError(403, "FORBIDDEN", "Admin access requires an administrator account.");
  }

  const name =
    (typeof data.user.user_metadata?.full_name === "string" && data.user.user_metadata.full_name) ||
    (typeof data.user.user_metadata?.name === "string" && data.user.user_metadata.name) ||
    (profile?.full_name as string | undefined) ||
    body.email.split("@")[0];

  return jsonOk({
    user: {
      id: data.user.id,
      name,
      email: data.user.email ?? body.email,
      role: "admin",
    },
  });
});

export const GET = route(async () => {
  const ctx = await requireUser();
  return NextResponse.json({
    success: true,
    data: {
      user: {
        id: ctx.user.id,
        name: ctx.profile.full_name,
        email: ctx.profile.email,
        role: ctx.profile.role,
      },
    },
    error: null,
  });
});
