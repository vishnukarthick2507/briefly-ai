import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export interface DemoDeveloperTeam {
  key: "team1" | "team2";
  name: string;
  email: string;
  description: string;
}

export const DEMO_DEVELOPER_TEAMS: readonly DemoDeveloperTeam[] = [
  {
    key: "team1",
    name: "Team 1",
    email: "team1@briefly-ai.demo",
    description: "Full-stack delivery team for client handover projects.",
  },
  {
    key: "team2",
    name: "Team 2",
    email: "team2@briefly-ai.demo",
    description: "Product engineering team for parallel client handovers.",
  },
] as const;

export function findDemoDeveloperTeam(key: string): DemoDeveloperTeam | null {
  return DEMO_DEVELOPER_TEAMS.find((team) => team.key === key) ?? null;
}

export function isDemoDeveloperEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return DEMO_DEVELOPER_TEAMS.some((team) => team.email === normalized);
}

export interface ProvisionedDeveloperTeam {
  id: string;
  key: "team1" | "team2";
  name: string;
  email: string;
  role: "developer";
}

/**
 * Ensures the two persistent demo developer identities (Team 1 and Team 2)
 * exist in Supabase Auth and `profiles`. Idempotent: existing accounts are
 * reused and never overwritten or reset.
 */
export async function ensureDemoDeveloperTeams(): Promise<ProvisionedDeveloperTeam[]> {
  const admin = createSupabaseAdminClient();
  const { data: listed, error: listError } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (listError) throw listError;

  const results: ProvisionedDeveloperTeam[] = [];

  for (const team of DEMO_DEVELOPER_TEAMS) {
    let userId = listed.users.find(
      (user) => user.email?.toLowerCase() === team.email,
    )?.id ?? null;

    if (!userId) {
      const { data, error } = await admin.auth.admin.createUser({
        email: team.email,
        password: `${crypto.randomUUID()}Aa1!`,
        email_confirm: true,
        user_metadata: { full_name: team.name, name: team.name, demo_team: true },
      });
      if (error) {
        // Handle concurrent provisioning gracefully by re-listing once.
        const retryList = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        const existingAfterRace = retryList.data?.users.find(
          (user) => user.email?.toLowerCase() === team.email,
        );
        if (!existingAfterRace) throw error;
        userId = existingAfterRace.id;
      } else {
        userId = data.user.id;
      }
    }

    const { error: profileError } = await admin
      .from("profiles")
      .upsert(
        {
          id: userId,
          full_name: team.name,
          email: team.email,
          role: "developer",
        },
        { onConflict: "id" },
      );
    if (profileError) throw profileError;

    results.push({
      id: userId,
      key: team.key,
      name: team.name,
      email: team.email,
      role: "developer",
    });
  }

  return results;
}
