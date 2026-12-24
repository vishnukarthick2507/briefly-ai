import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Loads .env.local values for tests. Existing process values win. */
export function loadLocalEnv(): void {
  const file = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index < 0) continue;
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

/** Refuses to run against hosted or remote Supabase. */
export function assertLocalSupabaseUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is not a valid URL.");
  }
  if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
    throw new Error(
      "Refusing to run integration tests against a non-local Supabase URL. Use the local stack only.",
    );
  }
}

export interface LocalSupabaseConfig {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

export function getLocalSupabaseConfig(): LocalSupabaseConfig {
  loadLocalEnv();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  assertLocalSupabaseUrl(url);
  if (!anonKey) throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY is missing in .env.local.");

  let serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!serviceRoleKey) {
    const output = execFileSync("supabase", ["status", "-o", "env"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    for (const line of output.split(/\r?\n/)) {
      const index = line.indexOf("=");
      if (index > 0 && line.slice(0, index) === "SERVICE_ROLE_KEY") {
        serviceRoleKey = line.slice(index + 1).trim().replace(/^"|"$/g, "");
      }
    }
  }
  if (!serviceRoleKey) {
    throw new Error("Local Supabase service role key was not found.");
  }
  return { url, anonKey, serviceRoleKey };
}

export function createAnonClient(config: Pick<LocalSupabaseConfig, "url" | "anonKey">): SupabaseClient {
  assertLocalSupabaseUrl(config.url);
  return createClient(config.url, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export function createServiceClient(config: LocalSupabaseConfig): SupabaseClient {
  assertLocalSupabaseUrl(config.url);
  return createClient(config.url, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function createTestUser(
  admin: SupabaseClient,
  input: { email: string; password: string; name: string },
): Promise<string> {
  const { data, error } = await admin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: input.name },
  });
  if (error || !data.user) {
    throw new Error(`Could not create local test user: ${error?.message ?? "unknown"}`);
  }
  return data.user.id;
}

export async function signIn(
  config: Pick<LocalSupabaseConfig, "url" | "anonKey">,
  email: string,
  password: string,
): Promise<{ client: SupabaseClient; userId: string }> {
  const client = createAnonClient(config);
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    throw new Error(`Could not sign in local test user: ${error?.message ?? "unknown"}`);
  }
  return { client, userId: data.user.id };
}

export async function deleteTestUsers(admin: SupabaseClient, userIds: string[]): Promise<void> {
  for (const id of userIds) {
    try {
      // Remove project rows first so submission/brief constraints cannot block
      // user deletion. This runs only against the local test stack.
      const { data: projects } = await admin.from("projects").select("id").eq("user_id", id);
      const projectIds = (projects ?? []).map((row) => row.id as string);
      if (projectIds.length > 0) {
        await admin.from("project_submissions").delete().in("project_id", projectIds);
        await admin.from("projects").delete().in("id", projectIds);
      }
      await admin.auth.admin.deleteUser(id);
    } catch {
      // best-effort cleanup of local test data only
    }
  }
}
