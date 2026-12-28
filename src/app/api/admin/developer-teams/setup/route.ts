import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireUser, requireAdmin, ApiError } from "@/lib/server/api";

/**
 * Creates two persistent demo developer identities for the public hackathon.
 * Idempotent: existing accounts are reused and never overwritten.
 */
export async function POST() {
  try {
    const ctx = await requireUser();
    requireAdmin(ctx);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) throw new ApiError(503, "CONFIGURATION_ERROR", "Developer demo setup is not configured.");
    const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const teams = [
      { email: "team1@briefly-ai.demo", name: "Team 1" },
      { email: "team2@briefly-ai.demo", name: "Team 2" },
    ];
    const results = [];
    for (const team of teams) {
      let userId: string | null = null;
      const { data: listed, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (listError) throw listError;
      const existing = listed.users.find((u) => u.email?.toLowerCase() === team.email);
      if (existing) userId = existing.id;
      if (!userId) {
        const { data, error } = await admin.auth.admin.createUser({
          email: team.email,
          password: crypto.randomUUID() + "Aa1!",
          email_confirm: true,
          user_metadata: { full_name: team.name, name: team.name, demo_team: true },
        });
        if (error) throw error;
        userId = data.user.id;
      }
      const { error: profileError } = await admin.from("profiles").upsert({
        id: userId, full_name: team.name, email: team.email, role: "developer",
      }, { onConflict: "id" });
      if (profileError) throw profileError;
      results.push({ id: userId, name: team.name, email: team.email, role: "developer" });
    }
    return NextResponse.json({ success: true, data: results, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not set up demo developer teams.";
    console.error("developer-team-setup", message);
    return NextResponse.json({ success: false, data: null, error: { code: "SETUP_FAILED", message } }, { status: 500 });
  }
}
