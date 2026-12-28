import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, jsonOk, route, requireUser } from "@/lib/server/api";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  DEMO_DEVELOPER_TEAM_KEYS,
  ensureDemoDeveloperTeams,
  findDemoDeveloperTeam,
} from "@/lib/developer-teams";

const demoTeamSchema = z.object({
  team: z.enum(DEMO_DEVELOPER_TEAM_KEYS),
});

const passwordLoginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export const GET = route(async () => {
  const ctx = await requireUser();
  if (ctx.isAnonymous || (ctx.profile.role !== "developer" && ctx.profile.role !== "admin")) {
    throw new ApiError(401, "UNAUTHENTICATED", "Sign in with a developer account to continue.");
  }
  return jsonOk({
    user: {
      id: ctx.user.id,
      name: ctx.profile.full_name,
      email: ctx.profile.email,
      role: ctx.profile.role,
    },
  });
});

export const POST = route(async (request: Request) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError(400, "VALIDATION_ERROR", "The request body must be valid JSON.");
  }

  const supabase = await createSupabaseServerClient();

  // Mode 1: One-click hackathon demo team sign-in (Team 1 / Team 2).
  // Establishes a genuine Supabase Auth session for the real developer profile
  // using server-only generateLink + verifyOtp. No passwords are stored or exposed.
  if (typeof raw === "object" && raw !== null && "team" in raw) {
    const parsed = demoTeamSchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError(400, "VALIDATION_ERROR", "Choose a valid developer team (Team 1 through Team 10).");
    }
    const teamMeta = findDemoDeveloperTeam(parsed.data.team);
    if (!teamMeta) {
      throw new ApiError(400, "VALIDATION_ERROR", "Unknown developer team.");
    }

    const teams = await ensureDemoDeveloperTeams();
    const provisioned = teams.find((t) => t.key === teamMeta.key);
    if (!provisioned) {
      throw new ApiError(500, "INTERNAL_ERROR", "Could not provision the selected developer team.");
    }

    const admin = createSupabaseAdminClient();
    const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: provisioned.email,
    });
    const tokenHash = linkData?.properties?.hashed_token;
    if (linkError || !tokenHash) {
      console.error("developer-login generateLink failed", linkError?.message);
      throw new ApiError(500, "INTERNAL_ERROR", "Could not start the developer session.");
    }

    const { data: verified, error: verifyError } = await supabase.auth.verifyOtp({
      type: "magiclink",
      token_hash: tokenHash,
    });
    if (verifyError || !verified.user) {
      console.error("developer-login verifyOtp failed", verifyError?.message);
      throw new ApiError(500, "INTERNAL_ERROR", "Could not verify the developer session.");
    }

    return jsonOk({
      user: {
        id: verified.user.id,
        name: provisioned.name,
        email: provisioned.email,
        role: "developer",
      },
    });
  }

  // Mode 2: Standard email + password sign-in for developer accounts.
  const parsed = passwordLoginSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Enter a valid email and password.",
    );
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error || !data.user) {
    throw new ApiError(401, "UNAUTHENTICATED", "Email or password is incorrect.");
  }

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, full_name, email, role")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile || (profile.role !== "developer" && profile.role !== "admin")) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    throw new ApiError(403, "FORBIDDEN", "This account does not have developer workspace access.");
  }

  return jsonOk({
    user: {
      id: data.user.id,
      name: profile.full_name || data.user.email || "Developer",
      email: profile.email || data.user.email || parsed.data.email,
      role: profile.role,
    },
  });
});

export const DELETE = route(async () => {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  return NextResponse.json({ success: true, data: { signedOut: true }, error: null });
});
