import { NextResponse } from "next/server";
import { requireUser, requireAdmin, route } from "@/lib/server/api";
import { ensureDemoDeveloperTeams } from "@/lib/developer-teams";

/**
 * Ensures the two persistent demo developer identities (Team 1 and Team 2)
 * exist in Supabase Auth and profiles. Idempotent: existing accounts are reused.
 */
export const POST = route(async () => {
  const ctx = await requireUser();
  requireAdmin(ctx);
  const teams = await ensureDemoDeveloperTeams();
  return NextResponse.json({ success: true, data: teams, error: null });
});
