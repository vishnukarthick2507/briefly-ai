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

type SupabaseStatusEnv = Record<string, string>;

/** Reads `supabase status -o env` from the local stack. Returns empty on failure. */
export function readLocalSupabaseStatus(): SupabaseStatusEnv {
  const result: SupabaseStatusEnv = {};
  try {
    const output = execFileSync("supabase", ["status", "-o", "env"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    for (const line of output.split(/\r?\n/)) {
      const index = line.indexOf("=");
      if (index <= 0) continue;
      const key = line.slice(0, index).trim();
      const value = line.slice(index + 1).trim().replace(/^"|"$/g, "");
      if (key) result[key] = value;
    }
  } catch {
    // Local stack is not running or the CLI is unavailable.
  }
  return result;
}

const LOCAL_SETUP_HELP =
  "Start the isolated local Supabase stack with `npx supabase start`, then run the migrations with `npx supabase db reset`. " +
  "Set NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 in .env.local if it is missing.";

/** Refuses to run against hosted or remote Supabase. */
export function assertLocalSupabaseUrl(url: string): void {
  if (!url) {
    throw new Error(`NEXT_PUBLIC_SUPABASE_URL is missing. ${LOCAL_SETUP_HELP}`);
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      `NEXT_PUBLIC_SUPABASE_URL is not a valid URL (value present but unreadable). ${LOCAL_SETUP_HELP}`,
    );
  }
  if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
    throw new Error(
      `Refusing to run integration tests against a non-local Supabase URL (${parsed.hostname}). Use the local stack only.`,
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

  const envUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const envAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const envServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

  let status: SupabaseStatusEnv | null = null;
  const statusValue = (key: string): string => {
    if (status === null) status = readLocalSupabaseStatus();
    return status[key] ?? "";
  };

  let url = envUrl;
  if (!url || !isValidUrl(url)) {
    url = statusValue("API_URL");
  }
  const anonKey = envAnonKey || statusValue("ANON_KEY");
  const serviceRoleKey = envServiceKey || statusValue("SERVICE_ROLE_KEY");

  assertLocalSupabaseUrl(url);
  if (!anonKey) {
    throw new Error(`NEXT_PUBLIC_SUPABASE_ANON_KEY is missing. ${LOCAL_SETUP_HELP}`);
  }
  if (!serviceRoleKey) {
    throw new Error(`Local Supabase service role key was not found. ${LOCAL_SETUP_HELP}`);
  }
  return { url, anonKey, serviceRoleKey };
}

function isValidUrl(value: string): boolean {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

/** Local email capture (Mailpit) URL used for verification tests. */
export function getLocalMailpitUrl(): string {
  loadLocalEnv();
  const configured = process.env.MAILPIT_URL;
  if (configured) return configured.replace(/\/$/, "");
  const statusUrl = readLocalSupabaseStatus().MAILPIT_URL;
  if (statusUrl) return statusUrl.replace(/\/$/, "");
  return "http://127.0.0.1:54324";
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
