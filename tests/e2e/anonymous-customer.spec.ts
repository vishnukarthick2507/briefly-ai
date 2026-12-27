import { expect, test, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  assertLocalSupabaseUrl,
  createServiceClient,
  createTestUser,
  deleteTestUsers,
  getLocalSupabaseConfig,
  loadLocalEnv,
} from "../helpers/local";

/**
 * Anonymous customer journey and admin authentication (local stack only).
 *
 * Covers: homepage entry without login, anonymous project creation, refresh
 * persistence, ownership isolation across browsers, admin authentication,
 * admin dashboard visibility of guest projects, and admin API protection.
 */

loadLocalEnv();
const config = getLocalSupabaseConfig();
assertLocalSupabaseUrl(config.url);

const PASSWORD = "LocalTest123!";
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const TITLE_PREFIX = `Guest QA ${SUFFIX}`;
const PROJECT_TITLE = `${TITLE_PREFIX} ordering`;
const ADMIN = {
  name: "QA Guest Admin",
  email: `qa-guest-admin-${SUFFIX}@example.test`,
  password: PASSWORD,
};

let service: SupabaseClient;
let adminId = "";
let projectId = "";

test.beforeAll(async () => {
  service = createServiceClient(config);
  adminId = await createTestUser(service, ADMIN);
  const promoted = await service.from("profiles").update({ role: "admin" }).eq("id", adminId);
  if (promoted.error) {
    throw new Error(`Could not promote local test admin: ${promoted.error.message}`);
  }
});

test.afterAll(async () => {
  if (!service) return;
  const userIds = new Set<string>();
  if (adminId) userIds.add(adminId);
  const { data: projects } = await service
    .from("projects")
    .select("id, user_id")
    .like("title", `${TITLE_PREFIX}%`);
  const projectIds = (projects ?? []).map((row) => row.id as string);
  for (const row of projects ?? []) userIds.add(row.user_id as string);
  if (projectIds.length > 0) {
    await service.from("project_submissions").delete().in("project_id", projectIds);
    await service.from("projects").delete().in("id", projectIds);
  }
  await deleteTestUsers(service, Array.from(userIds));
});

function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

test("guest creates a project without login, keeps it after refresh and other guests cannot see it", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const pageErrors = collectPageErrors(page);

  await page.goto("/");
  await expect(page.getByRole("link", { name: /Try Demo Without Login/i }).first()).toHaveAttribute(
    "href",
    "/demo",
  );
  await expect(page.getByText(/no account|no sign-up/i).first()).toBeVisible();

  await page.getByRole("link", { name: /Start a project/i }).first().click();
  await page.waitForURL("**/projects/new", { timeout: 60_000 });

  await page.locator("#project-title").fill(PROJECT_TITLE);
  await page.locator("#project-description").fill("A guest-created project for ordering food.");
  await page
    .locator("#project-initialIdea")
    .fill("I want a simple ordering site where local customers can place food orders.");

  await page.getByRole("button", { name: /Analyse idea & create project/i }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/, { timeout: 90_000 });
  projectId = page.url().split("/projects/")[1] ?? "";
  expect(projectId).toMatch(/^[0-9a-f-]{36}$/);

  await expect(page.getByRole("heading", { name: PROJECT_TITLE })).toBeVisible();
  await expect(page.getByText("Guest workspace")).toBeVisible();

  // Refresh keeps the same guest session and the project.
  await page.reload();
  await expect(page.getByRole("heading", { name: PROJECT_TITLE })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Guest workspace")).toBeVisible();

  // The project also appears in the guest dashboard.
  await page.goto("/dashboard");
  await expect(page.getByText(PROJECT_TITLE).first()).toBeVisible({ timeout: 60_000 });

  // No unexpected page errors during the journey.
  expect(pageErrors).toEqual([]);

  // A different browser (new guest session) cannot open or read the project.
  const otherContext = await browser.newContext();
  const otherPage = await otherContext.newPage();
  await otherPage.goto(`/projects/${projectId}`);
  await expect(otherPage.getByRole("heading", { name: "Project not found" }).first()).toBeVisible({
    timeout: 60_000,
  });
  const apiResponse = await otherContext.request.get(`/api/projects/${projectId}`);
  expect([403, 404]).toContain(apiResponse.status());
  const foreignUpdate = await otherContext.request.patch(`/api/projects/${projectId}`, {
    data: { title: "Hijacked title" },
  });
  expect([403, 404]).toContain(foreignUpdate.status());
  const foreignDelete = await otherContext.request.delete(`/api/projects/${projectId}`);
  expect([403, 404]).toContain(foreignDelete.status());
  const foreignExport = await otherContext.request.get(`/api/projects/${projectId}/brief/pdf`);
  expect([403, 404]).toContain(foreignExport.status());
  const ownerStillReads = await context.request.get(`/api/projects/${projectId}`);
  expect(ownerStillReads.status()).toBe(200);

  await otherContext.close();
  await context.close();
});

test("admin authentication is preserved and admin APIs reject guests", async ({ browser }) => {
  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();
  await guestPage.goto("/admin");
  await guestPage.waitForURL(/\/admin\/login/, { timeout: 60_000 });

  const guestApi = await guestContext.request.get("/api/admin/projects");
  expect([401, 403]).toContain(guestApi.status());

  // Make an independent guest project so this test does not depend on the first test.
  await guestPage.goto("/dashboard");
  const adminProjectTitle = `${TITLE_PREFIX} admin view`;
  const createResponse = await guestContext.request.post("/api/projects", {
    data: {
      title: adminProjectTitle,
      description: "A guest project checked by the admin.",
      industry: "Hospitality & Food",
      initialIdea: "I want a simple ordering site where local customers can place food orders.",
    },
  });
  expect(createResponse.status()).toBe(201);
  const createJson = (await createResponse.json()) as { data?: { id?: string } };
  const createdId = createJson.data?.id ?? "";
  expect(createdId).toMatch(/^[0-9a-f-]{36}$/);
  const guestAdminDetail = await guestContext.request.get(`/api/admin/projects/${createdId}`);
  expect([401, 403]).toContain(guestAdminDetail.status());
  await guestContext.close();

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  await adminPage.goto("/admin/login");
  await adminPage.locator("#auth-email").fill(ADMIN.email);
  await adminPage.locator("#auth-password").fill(ADMIN.password);
  await adminPage.getByRole("button", { name: /Sign in to Admin/i }).click();
  await adminPage.waitForURL(/\/admin$/, { timeout: 60_000 });

  await adminPage.goto("/admin/projects");
  await expect(adminPage.getByText(adminProjectTitle).first()).toBeVisible({ timeout: 60_000 });
  await expect(adminPage.getByText("Guest user").first()).toBeVisible();

  const adminApi = await adminContext.request.get("/api/admin/projects");
  expect(adminApi.status()).toBe(200);

  // Existing admin pages and read APIs still work after guest access changes.
  for (const path of [
    "/admin",
    "/admin/users",
    "/admin/clients",
    "/admin/projects",
    "/admin/notifications",
    "/admin/settings",
    "/admin/submissions",
    "/admin/developers",
    "/admin/registered-users",
    "/admin/projects/" + createdId,
  ]) {
    const response = await adminPage.goto(path);
    expect(response?.status(), `GET ${path}`).toBe(200);
  }
  for (const path of [
    "/api/admin/projects",
    `/api/admin/projects/${createdId}`,
    "/api/admin/users",
    "/api/admin/clients",
    "/api/admin/notifications",
    "/api/admin/registered-users",
  ]) {
    const response = await adminContext.request.get(path);
    expect(response.status(), `GET ${path}`).toBe(200);
  }
  await adminContext.close();
});

test("public read-only demo still works without login", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const pageErrors = collectPageErrors(page);

  await page.goto("/demo");
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByText("PUBLIC DEMO – READ ONLY")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("heading", { name: /Food Ordering Platform/i }).first()).toBeVisible();

  await page.getByRole("link", { name: /^Requirements/ }).first().click();
  await page.waitForURL(/\/demo\/requirements$/);
  await expect(page.getByText(/REQ-001/).first()).toBeVisible({ timeout: 60_000 });

  // No customer login or signup is shown or required in the demo.
  await expect(page.getByRole("link", { name: /^Sign in$/i })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Sign up$/i })).toHaveCount(0);
  expect(pageErrors).toEqual([]);

  await context.close();
});
