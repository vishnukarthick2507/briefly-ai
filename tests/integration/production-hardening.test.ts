import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  assertLocalSupabaseUrl,
  createAnonClient,
  createServiceClient,
  createTestUser,
  getLocalSupabaseConfig,
  signIn,
  type LocalSupabaseConfig,
} from "../helpers/local";

/**
 * Local checks for production hardening: API privileges, signup with
 * confirmations disabled, duplicate email handling and admin role escalation.
 */

let config: LocalSupabaseConfig;
let admin: SupabaseClient;
let anon: SupabaseClient;
let adminUserId = "";
let plainUserId = "";
let signupUserId = "";

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const adminUser = {
  email: `briefly-hardening-admin-${suffix}@example.test`,
  password: "LocalTest123!",
  name: "Hardening Admin",
};
const plainUser = {
  email: `briefly-hardening-plain-${suffix}@example.test`,
  password: "LocalTest123!",
  name: "Hardening Plain",
};
const signupEmail = `briefly-hardening-signup-${suffix}@example.test`;

async function authUserExists(email: string): Promise<boolean> {
  const users = await admin.auth.admin.listUsers({ perPage: 1000 });
  return (users.data?.users ?? []).some((user) => user.email?.toLowerCase() === email.toLowerCase());
}

describe("production hardening on the isolated local stack", () => {
  beforeAll(async () => {
    config = getLocalSupabaseConfig();
    assertLocalSupabaseUrl(config.url);
    admin = createServiceClient(config);
    anon = createAnonClient(config);
    adminUserId = await createTestUser(admin, adminUser);
    plainUserId = await createTestUser(admin, plainUser);
  });

  afterAll(async () => {
    if (!admin) return;
    const ids = [adminUserId, plainUserId, signupUserId].filter(Boolean);
    // Remove audit rows created by role changes before deleting the users.
    if (plainUserId) {
      await admin.from("audit_events").delete().contains("metadata", { userId: plainUserId });
    }
    for (const id of ids) {
      await admin.auth.admin.deleteUser(id);
    }
  });

  it("grants API roles DML access while RLS still blocks anonymous rows", async () => {
    // Without a table grant this errors with permission denied; with grant + RLS it returns [].
    const anonRead = await anon.from("projects").select("id").limit(1);
    expect(anonRead.error).toBeNull();
    expect(anonRead.data).toEqual([]);

    // Service-role reads work (email delivery helpers depend on this).
    const serviceRead = await admin.from("email_notifications").select("id").limit(1);
    expect(serviceRead.error).toBeNull();
  });

  it("signs up with email/password without email confirmation and creates the profile", async () => {
    const signUp = await anon.auth.signUp({
      email: signupEmail,
      password: "LocalTest123!",
      options: {
        data: {
          full_name: "Hackathon Signup",
          phone: "+15550101010",
          company: "Hackathon Co",
        },
      },
    });
    expect(signUp.error).toBeNull();
    expect(signUp.data.user).toBeTruthy();
    expect(signUp.data.session).not.toBeNull();
    signupUserId = signUp.data.user?.id ?? "";

    const { data: profile, error } = await anon
      .from("profiles")
      .select("full_name, email, phone, company, role")
      .eq("id", signupUserId)
      .maybeSingle();
    expect(error).toBeNull();
    expect(profile).toMatchObject({
      full_name: "Hackathon Signup",
      email: signupEmail,
      phone: "+15550101010",
      company: "Hackathon Co",
      role: "client",
    });

    // Same credentials can log in again and the profile persists.
    const secondClient = createAnonClient(config);
    const signInResult = await secondClient.auth.signInWithPassword({
      email: signupEmail,
      password: "LocalTest123!",
    });
    expect(signInResult.error).toBeNull();
    expect(signInResult.data.user?.id).toBe(signupUserId);
    const { data: profileAfter } = await secondClient
      .from("profiles")
      .select("role, phone, company")
      .eq("id", signupUserId)
      .maybeSingle();
    expect(profileAfter).toMatchObject({ role: "client", phone: "+15550101010", company: "Hackathon Co" });
  });

  it("handles a duplicate signup without creating a second account", async () => {
    const duplicate = await anon.auth.signUp({
      email: signupEmail,
      password: "LocalTest123!",
      options: { data: { full_name: "Duplicate User" } },
    });
    // Supabase may return an obfuscated user or an error; either way no second user exists.
    if (!duplicate.error && duplicate.data.user) {
      expect(duplicate.data.user.id).toBe(signupUserId);
    }
    const users = await admin.auth.admin.listUsers({ perPage: 1000 });
    const matches = (users.data?.users ?? []).filter((u) => u.email?.toLowerCase() === signupEmail.toLowerCase());
    expect(matches).toHaveLength(1);
    const { data: profiles } = await admin.from("profiles").select("id").eq("email", signupEmail);
    expect(profiles).toHaveLength(1);
    expect(await authUserExists(signupEmail)).toBe(true);
  });

  it("blocks customer self-promotion to admin", async () => {
    const signed = await signIn(config, plainUser.email, plainUser.password);
    const client = signed.client;

    const selfUpdate = await client.from("profiles").update({ role: "admin" }).eq("id", plainUserId);
    expect(selfUpdate.error).toBeTruthy();
    expect(selfUpdate.error?.message ?? "").toMatch(/FORBIDDEN_ROLE_CHANGE|row-level security/i);

    const rpcCall = await client.rpc("admin_set_user_role", { p_user_id: plainUserId, p_role: "admin" });
    expect(rpcCall.error).toBeTruthy();
    expect(rpcCall.error?.message ?? "").toMatch(/FORBIDDEN|permission/i);

    const { data: profile } = await admin.from("profiles").select("role").eq("id", plainUserId).single();
    expect(profile?.role).toBe("client");
  });

  it("allows admin role management only after the approved admin role assignment", async () => {
    // Mirrors the approved provisioning path (SQL run by the DB owner; auth.uid() is null).
    const promote = await admin.from("profiles").update({ role: "admin" }).eq("id", adminUserId);
    expect(promote.error).toBeNull();

    const signedAdmin = await signIn(config, adminUser.email, adminUser.password);
    const adminRpc = await signedAdmin.client.rpc("admin_set_user_role", {
      p_user_id: plainUserId,
      p_role: "developer",
    });
    expect(adminRpc.error).toBeNull();
    expect(adminRpc.data).toMatchObject({ userId: plainUserId, role: "developer", changed: true });

    const restore = await signedAdmin.client.rpc("admin_set_user_role", {
      p_user_id: plainUserId,
      p_role: "client",
    });
    expect(restore.error).toBeNull();
    expect(restore.data).toMatchObject({ userId: plainUserId, role: "client", changed: true });

    const { data: auditRows } = await admin
      .from("audit_events")
      .select("id")
      .eq("event_type", "role_changed")
      .contains("metadata", { userId: plainUserId });
    expect((auditRows ?? []).length).toBeGreaterThanOrEqual(2);

    // A non-admin still cannot call the RPC.
    const signedPlain = await signIn(config, plainUser.email, plainUser.password);
    const denied = await signedPlain.client.rpc("admin_set_user_role", {
      p_user_id: adminUserId,
      p_role: "client",
    });
    expect(denied.error).toBeTruthy();
    expect(denied.error?.message ?? "").toMatch(/FORBIDDEN/i);
  });
});
