import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  assertLocalSupabaseUrl,
  createServiceClient,
  deleteTestUsers,
  getLocalSupabaseConfig,
  loadLocalEnv,
} from "../helpers/local";

/**
 * Local browser checks for email/password auth and Google OAuth handling.
 *
 * Safety:
 * - Local Supabase only (asserted).
 * - Synthetic accounts only. No real Google credentials are used.
 * - The app server must be started with email delivery disabled.
 */

loadLocalEnv();
const config = getLocalSupabaseConfig();
assertLocalSupabaseUrl(config.url);

const PASSWORD = "LocalTest123!";
const EVIDENCE_DIR = path.join(os.tmpdir(), "briefly-phase4-evidence");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const createdUserIds: string[] = [];
let service: SupabaseClient;

async function waitForHydration(page: Page, selector: string): Promise<void> {
  await page.waitForFunction(
    (target) => {
      const element = document.querySelector(target);
      return Boolean(element) && Object.keys(element as object).some((key) => key.startsWith("__reactProps"));
    },
    selector,
    { timeout: 60_000 },
  );
}

async function signInThroughUi(page: Page, email: string): Promise<number> {
  await page.goto("/login", { waitUntil: "networkidle" });
  await waitForHydration(page, "#auth-email");
  await page.locator("#auth-email").fill(email);
  await page.locator("#auth-password").fill(PASSWORD);
  const responsePromise = page.waitForResponse(
    (response) => response.url().includes("/api/auth/login") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Sign in" }).click();
  const response = await responsePromise;
  await page.waitForURL(/\/dashboard/, { timeout: 60_000 });
  return response.status();
}

async function sessionUser(page: Page): Promise<{ status: number; user: { id: string; email: string; role: string } | null }> {
  return page.evaluate(async () => {
    const res = await fetch("/api/auth/session", { cache: "no-store" });
    const body = await res.json();
    return { status: res.status, user: body?.data?.user ?? null };
  });
}

async function signOutThroughUi(page: Page): Promise<number> {
  await page.goto("/dashboard", { waitUntil: "networkidle" });
  await waitForHydration(page, "details summary");
  await page.locator("details summary").click();
  const responsePromise = page.waitForResponse(
    (response) => response.url().includes("/api/auth/logout") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Sign out" }).click();
  const response = await responsePromise;
  await page.waitForURL(/\/login/, { timeout: 30_000 });
  return response.status();
}

test.describe.configure({ mode: "default" });

test.beforeAll(() => {
  service = createServiceClient(config);
});

test.afterAll(async () => {
  if (!service) return;
  await deleteTestUsers(service, createdUserIds);
});

test("email/password sign up creates a client account and session", async ({ page }) => {
  const email = `phase4-signup-${suffix}@example.test`;
  const name = "Phase4 Signup";

  await page.goto("/signup", { waitUntil: "networkidle" });
  await waitForHydration(page, "#auth-email");
  await page.locator("#auth-name").fill(name);
  await page.locator("#auth-email").fill(email);
  await page.locator("#auth-phone").fill("+15550102002");
  await page.locator("#auth-password").fill(PASSWORD);
  await page.locator("#auth-confirm").fill(PASSWORD);
  await page.locator("#auth-terms").check();
  const responsePromise = page.waitForResponse(
    (response) => response.url().includes("/api/auth/signup") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Create account" }).click();
  const response = await responsePromise;
  console.log(`[signup] status=${response.status()}`);
  expect(response.status()).toBe(201);

  await page.waitForURL(/\/dashboard/, { timeout: 60_000 });
  const session = await sessionUser(page);
  expect(session.status).toBe(200);
  expect(session.user?.email).toBe(email);
  expect(session.user?.role).toBe("client");
  if (session.user?.id) createdUserIds.push(session.user.id);

  const profile = await service
    .from("profiles")
    .select("id, full_name, email, role")
    .eq("email", email)
    .maybeSingle();
  expect(profile.error).toBeNull();
  expect(profile.data?.role).toBe("client");
  expect(profile.data?.full_name).toBe(name);

  // Session persists across a reload.
  await page.reload({ waitUntil: "networkidle" });
  await expect(page).toHaveURL(/\/dashboard/);
  const persisted = await sessionUser(page);
  expect(persisted.user?.email).toBe(email);
  console.log("[signup] profile, session and reload persistence verified");
});

test("sign in, session persistence, logout, protected API denial, and sign in again", async ({ page }) => {
  const email = `phase4-login-${suffix}@example.test`;
  const created = await service.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: "Phase4 Login" },
  });
  expect(created.error).toBeNull();
  const userId = created.data.user!.id;
  createdUserIds.push(userId);

  const loginStatus = await signInThroughUi(page, email);
  expect(loginStatus).toBe(200);
  console.log("[login] status=200 and /dashboard reached");

  const session = await sessionUser(page);
  expect(session.status).toBe(200);
  expect(session.user?.id).toBe(userId);
  expect(session.user?.email).toBe(email);
  expect(session.user?.role).toBe("client");
  console.log("[login] session 200 with user");

  await page.reload({ waitUntil: "networkidle" });
  await expect(page).toHaveURL(/\/dashboard/);
  const persisted = await sessionUser(page);
  expect(persisted.user?.id).toBe(userId);
  console.log("[login] session persisted after reload");

  const logoutStatus = await signOutThroughUi(page);
  expect(logoutStatus).toBe(200);
  console.log("[logout] status=200 and /login reached");

  const afterLogout = await sessionUser(page);
  expect(afterLogout.status).toBe(200);
  expect(afterLogout.user).toBeNull();

  const protectedApi = await page.evaluate(async () => {
    const res = await fetch("/api/projects", { cache: "no-store" });
    return { status: res.status, body: await res.json() };
  });
  console.log(`[logout] protected API status=${protectedApi.status} success=${protectedApi.body?.success}`);
  expect(protectedApi.status).toBe(401);
  expect(protectedApi.body.success).toBe(false);

  // Sign in again after logout; session is restored.
  const secondLoginStatus = await signInThroughUi(page, email);
  expect(secondLoginStatus).toBe(200);
  const restored = await sessionUser(page);
  expect(restored.user?.id).toBe(userId);
  console.log("[login] second sign-in restored the session");

  await page.screenshot({
    path: path.join(EVIDENCE_DIR, "auth-signed-in.png"),
    fullPage: true,
  });
});

test("OAuth initiation reports missing local Google configuration safely", async ({ page }) => {
  await page.goto("/login", { waitUntil: "networkidle" });
  await waitForHydration(page, "#auth-email");
  const result = await page.evaluate(async () => {
    const res = await fetch("/api/auth/google?next=%2Fadmin%2Fnotifications", { cache: "no-store" });
    return { status: res.status, body: await res.json() };
  });
  console.log(`[oauth-init] status=${result.status} code=${result.body?.error?.code} message=${result.body?.error?.message}`);
  expect(result.status).toBe(503);
  expect(result.body.success).toBe(false);
  expect(result.body.error.code).toBe("CONFIGURATION_ERROR");
  expect(result.body.error.message).toContain("Google sign-in is not configured");

  // The button surfaces the same friendly error instead of leaving the app.
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(
    page.locator('div[role="alert"]').filter({ hasText: "Google sign-in is not configured" }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/login/);
  await page.screenshot({
    path: path.join(EVIDENCE_DIR, "oauth-not-configured.png"),
    fullPage: true,
  });
  console.log("[oauth-init] Google button shows friendly configuration error");
});

test("OAuth callback handles missing, cancelled, failed and invalid codes safely", async ({ page }) => {
  const cases = [
    { url: "/auth/callback", expectedError: "missing_code", expectedText: "Google sign-in could not be completed" },
    {
      url: "/auth/callback?error=access_denied&error_description=User%20denied%20consent",
      expectedError: "access_denied",
      expectedText: "Google sign-in was cancelled",
    },
    {
      url: "/auth/callback?error=server_error&error_description=raw%20provider%20secret",
      expectedError: "oauth_failed",
      expectedText: "Google sign-in could not be completed",
    },
    {
      url: "/auth/callback?code=invalid-local-code&next=%2F%2Fevil.example",
      expectedError: "oauth_failed",
      expectedText: "Google sign-in could not be completed",
    },
  ];

  for (const item of cases) {
    await page.goto(item.url);
    await page.waitForURL(/\/login\?error=/, { timeout: 30_000 });
    const url = new URL(page.url());
    console.log(`[oauth-callback] ${item.url} -> path=${url.pathname} error=${url.searchParams.get("error")}`);
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("error")).toBe(item.expectedError);
    expect(url.searchParams.get("error_description")).toBeNull();
    await expect(
      page.locator('div[role="alert"]').filter({ hasText: item.expectedText }),
    ).toBeVisible({ timeout: 30_000 });
    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toContain("raw provider secret");
    expect(bodyText).not.toContain("evil.example");
  }
  await page.screenshot({
    path: path.join(EVIDENCE_DIR, "oauth-cancelled-error.png"),
    fullPage: true,
  });
  console.log("[oauth-callback] error and redirect validation verified");
});

test("Google-style new user gets one client profile and existing role is preserved", async () => {
  const email = `phase4-google-like-${suffix}@example.test`;
  const created = await service.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { name: "Google Synthetic", full_name: "Google Synthetic", avatar_url: "https://example.test/avatar.png" },
    app_metadata: { provider: "google", providers: ["google"] },
  });
  expect(created.error).toBeNull();
  const userId = created.data.user!.id;
  createdUserIds.push(userId);

  const firstProfile = await service
    .from("profiles")
    .select("id, full_name, email, role")
    .eq("id", userId);
  expect(firstProfile.error).toBeNull();
  expect(firstProfile.data).toHaveLength(1);
  expect(firstProfile.data?.[0]?.role).toBe("client");
  expect(firstProfile.data?.[0]?.full_name).toBe("Google Synthetic");
  expect(firstProfile.data?.[0]?.email).toBe(email);

  const duplicate = await service.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { name: "Google Synthetic" },
  });
  expect(duplicate.error).not.toBeNull();
  const afterDuplicate = await service
    .from("profiles")
    .select("id")
    .eq("email", email);
  expect(afterDuplicate.data).toHaveLength(1);

  // Existing role must stay unchanged when auth metadata is updated.
  const roleUpdate = await service.from("profiles").update({ role: "developer" }).eq("id", userId);
  expect(roleUpdate.error).toBeNull();
  const metadataUpdate = await service.auth.admin.updateUserById(userId, {
    user_metadata: { name: "Google Synthetic Renamed", full_name: "Google Synthetic Renamed" },
  });
  expect(metadataUpdate.error).toBeNull();
  const afterUpdate = await service
    .from("profiles")
    .select("id, role")
    .eq("id", userId)
    .single();
  expect(afterUpdate.data?.role).toBe("developer");
  console.log("[google-like] single profile, client default role and role preservation verified locally");
});
