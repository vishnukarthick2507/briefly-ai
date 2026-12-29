import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, jsonOk, route, requireTeam } from "@/lib/server/api";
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

export const GET = route(async () => {
  const ctx = await requireTeam();
  if (ctx.isAnonymous || (ctx.profile.role !== "developer" && ctx.profile.role !== "admin")) {
    throw new ApiError(401, "UNAUTHENTICATED", "Choose a developer team to continue.");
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

  const supabase = await createSupabaseServerClient("team");

  // Opens a real Supabase session for the chosen team. The server makes a
  // one-time link and uses it at once, so no password exists to leak.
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
    console.error("developer-session generateLink failed", linkError?.message);
    throw new ApiError(500, "INTERNAL_ERROR", "Could not start the developer session.");
  }

  const { data: verified, error: verifyError } = await supabase.auth.verifyOtp({
    type: "magiclink",
    token_hash: tokenHash,
  });
  if (verifyError || !verified.user) {
    console.error("developer-session verifyOtp failed", verifyError?.message);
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
});

export const DELETE = route(async () => {
  const supabase = await createSupabaseServerClient("team");
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  return NextResponse.json({ success: true, data: { signedOut: true }, error: null });
});
