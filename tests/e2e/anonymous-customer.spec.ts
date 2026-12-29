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
 * Guest client journey (local stack only).
 *
 * Covers: homepage entry without login, anonymous project creation, refresh
 * persistence, ownership isolation across browsers, and the sample project.
 */

loadLocalEnv();
const config = getLocalSupabaseConfig();
assertLocalSupabaseUrl(config.url);

const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const TITLE_PREFIX = `Guest QA ${SUFFIX}`;
const PROJECT_TITLE = `${TITLE_PREFIX} ordering`;

let service: SupabaseClient;
let projectId = "";

test.beforeAll(() => {
  service = createServiceClient(config);
});

test.afterAll(async () => {
  if (!service) return;
  const userIds = new Set<string>();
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
  await expect(page.getByRole("link", { name: /Open the sample project/i }).first()).toHaveAttribute(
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

  // Every tab shows the sample project and links only to its own section.
  for (const tab of ["", "/requirements", "/questions", "/risks", "/review", "/brief", "/activity", "/conversation"]) {
    await page.goto(`/demo${tab}`);
    await expect(page.getByRole("heading", { name: /Food Ordering Platform/i }).first()).toBeVisible();
    await expect(page.locator("main, body").getByText("Project not found")).toHaveCount(0);
    await expect(page.locator('a[href^="/projects/demo"]')).toHaveCount(0);
  }

  // No customer login or signup is shown or required in the demo.
  await expect(page.getByRole("link", { name: /^Sign in$/i })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Sign up$/i })).toHaveCount(0);
  expect(pageErrors).toEqual([]);

  await context.close();
});
