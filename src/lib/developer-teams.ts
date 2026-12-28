import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type DemoDeveloperTeamKey =
  | "team1"
  | "team2"
  | "team3"
  | "team4"
  | "team5"
  | "team6"
  | "team7"
  | "team8"
  | "team9"
  | "team10";

export interface DemoDeveloperTeam {
  key: DemoDeveloperTeamKey;
  name: string;
  email: string;
  description: string;
}

const TEAM_DESCRIPTIONS: Record<number, string> = {
  1: "Core full-stack delivery team for client handovers.",
  2: "Product engineering team for parallel client handovers.",
  3: "Web platform and API integration team.",
  4: "SaaS workflow and automation engineering team.",
  5: "UI engineering and design systems team.",
  6: "Backend architecture and database engineering team.",
  7: "AI workflow and data pipeline delivery team.",
  8: "Mobile-responsive web and experience team.",
  9: "Security, reliability, and QA engineering team.",
  10: "Rapid prototyping and hackathon delivery team.",
};

export const DEMO_DEVELOPER_TEAMS: readonly DemoDeveloperTeam[] = Array.from(
  { length: 10 },
  (_, index) => {
    const number = index + 1;
    return {
      key: `team${number}` as DemoDeveloperTeamKey,
      name: `Team ${number}`,
      email: `team${number}@briefly-ai.demo`,
      description: TEAM_DESCRIPTIONS[number] ?? "Dedicated developer delivery team.",
    };
  },
);

export const DEMO_DEVELOPER_TEAM_KEYS = DEMO_DEVELOPER_TEAMS.map(
  (team) => team.key,
) as [DemoDeveloperTeamKey, ...DemoDeveloperTeamKey[]];

export function findDemoDeveloperTeam(key: string): DemoDeveloperTeam | null {
  return DEMO_DEVELOPER_TEAMS.find((team) => team.key === key) ?? null;
}

export function isDemoDeveloperEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return DEMO_DEVELOPER_TEAMS.some((team) => team.email === normalized);
}

/** Sort helper so Team 1, Team 2, ..., Team 10 sort numerically instead of Team 1, Team 10, Team 2. */
export function compareDeveloperTeamNames(a: string, b: string): number {
  const matchA = /^Team\s+(\d+)$/i.exec(a.trim());
  const matchB = /^Team\s+(\d+)$/i.exec(b.trim());
  if (matchA && matchB) {
    return Number(matchA[1]) - Number(matchB[1]);
  }
  if (matchA) return -1;
  if (matchB) return 1;
  return a.localeCompare(b);
}

export interface ProvisionedDeveloperTeam {
  id: string;
  key: DemoDeveloperTeamKey;
  name: string;
  email: string;
  role: "developer";
  created: boolean;
}

/**
 * Ensures all 10 persistent demo developer identities (Team 1 through Team 10)
 * exist in Supabase Auth and `profiles`. Idempotent: existing accounts are
 * reused and their credentials are never overwritten or reset.
 */
export async function ensureDemoDeveloperTeams(): Promise<ProvisionedDeveloperTeam[]> {
  const admin = createSupabaseAdminClient();
  const { data: listed, error: listError } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (listError) throw listError;

  const existingByEmail = new Map<string, string>();
  for (const user of listed.users) {
    if (user.email) {
      existingByEmail.set(user.email.toLowerCase(), user.id);
    }
  }

  const results: ProvisionedDeveloperTeam[] = [];

  for (const team of DEMO_DEVELOPER_TEAMS) {
    let userId = existingByEmail.get(team.email) ?? null;
    let created = false;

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
        created = true;
      }
      existingByEmail.set(team.email, userId);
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
      created,
    });
  }

  return results;
}
