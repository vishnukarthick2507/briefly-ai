import crypto from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  assertLocalSupabaseUrl,
  createAnonClient,
  createServiceClient,
  deleteTestUsers,
  getLocalSupabaseConfig,
  loadLocalEnv,
} from "../helpers/local";

/**
 * Guest customer + admin acceptance audit (local stack only).
 *
 * Customers use invisible anonymous sessions. Admin authentication remains
 * email/password through /admin/login. This spec covers guest project
 * ownership, admin read and mutation flows, and mutation authorization.
 */

loadLocalEnv();
const config = getLocalSupabaseConfig();
assertLocalSupabaseUrl(config.url);

const PASSWORD = "LocalTest123!";
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const adminAccount = {
  email: `accept-admin-${SUFFIX}@example.test`,
  name: "Acceptance Admin",
};
const developerAccount = {
  email: `accept-developer-${SUFFIX}@example.test`,
  name: "Acceptance Developer",
};
const projectTitle = `Acceptance Guest Project ${SUFFIX}`;
const internalNote = `ACCEPTANCE INTERNAL NOTE ${SUFFIX}`;

let service: SupabaseClient;
let adminId = "";
let developerId = "";
const createdUserIds: string[] = [];
const createdProjectIds: string[] = [];

async function createSyntheticStaff(
  email: string,
  name: string,
  role: "admin" | "developer",
): Promise<string> {
  const created = await service.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: name },
  });
  expect(created.error, `create synthetic ${role}`).toBeNull();
  const userId = created.data.user!.id;
  createdUserIds.push(userId);
  const updated = await service.from("profiles").update({ role }).eq("id", userId);
  expect(updated.error, `set synthetic ${role} role`).toBeNull();
  return userId;
}

async function waitForHydration(page: Page, selector: string): Promise<void> {
  await page.waitForFunction(
    (target) => {
      const element = document.querySelector(target);
      return (
        Boolean(element) &&
        Object.keys(element as object).some((key) => key.startsWith("__reactProps"))
      );
    },
    selector,
    { timeout: 60_000 },
  );
}

async function signInAdminViaUi(page: Page, email: string): Promise<void> {
  await page.goto("/admin/login", { waitUntil: "networkidle" });
  await waitForHydration(page, "#auth-email");
  await page.locator("#auth-email").fill(email);
  await page.locator("#auth-password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in to Admin" }).click();
  await page.waitForURL(/\/admin$/, { timeout: 60_000 });
}

async function newGuestContext(browser: Browser): Promise<{
  context: Awaited<ReturnType<Browser["newContext"]>>;
  page: Page;
}> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto("/dashboard", { waitUntil: "networkidle" });
  return { context, page };
}

async function createGuestProject(
  context: Awaited<ReturnType<Browser["newContext"]>>,
  title = projectTitle,
): Promise<{ id: string; ownerId: string }> {
  const response = await context.request.post("/api/projects", {
    data: {
      title,
      description: "A guest-created project for acceptance review.",
      industry: "Hospitality & Food",
      initialIdea: "I want a simple ordering site where local customers can place food orders.",
    },
  });
  expect(response.status(), "guest project creation").toBe(201);
  const body = (await response.json()) as { data?: { id?: string; userId?: string } };
  const id = body.data?.id ?? "";
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  createdProjectIds.push(id);
  const row = await service.from("projects").select("user_id").eq("id", id).single();
  expect(row.error, "load guest project owner").toBeNull();
  return { id, ownerId: row.data!.user_id as string };
}

async function seedSubmissionReady(projectId: string, ownerId: string): Promise<void> {
  const requirementId = crypto.randomUUID();
  const requirement = await service.from("requirements").insert({
    id: requirementId,
    project_id: projectId,
    code: `REQ-${SUFFIX.slice(-4).toUpperCase()}`,
    title: "Online ordering",
    description: "Customers can place orders online.",
    category: "functional",
    status: "confirmed",
    evidence: "Guest acceptance input",
    source_type: "initial_input",
    approval_status: "approved",
    priority: "high",
  });
  expect(requirement.error, "seed requirement").toBeNull();

  const now = new Date().toISOString();
  const briefContent = {
    executiveSummary: `Synthetic acceptance brief for ${projectTitle}.`,
    businessObjective: "Enable online ordering for local customers.",
    problemStatement: "Orders are currently taken by phone only.",
    targetUsers: ["Customers", "Restaurant staff"],
    scope: ["Online ordering"],
    outOfScope: ["Native mobile applications"],
    functionalRequirements: [
      {
        id: requirementId,
        code: `REQ-${SUFFIX.slice(-4).toUpperCase()}`,
        title: "Online ordering",
        description: "Customers can place orders online.",
        status: "confirmed",
        approvalStatus: "approved",
        priority: "high",
        evidence: "Guest acceptance input",
        category: "functional",
        sourceType: "initial_input",
      },
    ],
    nonFunctionalRequirements: [],
    technicalConstraints: ["Web application"],
    dependencies: ["Payment provider"],
    acceptanceCriteria: ["Orders appear in the staff dashboard"],
    risks: [],
    assumptions: [],
    unresolvedQuestions: [],
  };
  const brief = await service.from("briefs").insert({
    project_id: projectId,
    version: 1,
    content: briefContent,
    audit_status: "pass",
    audit_report: {
      missingSections: [],
      unsupportedClaims: [],
      unapprovedAssumptions: 0,
      pendingApprovals: 0,
      unresolvedHighPriorityQuestions: 0,
      unresolvedQuestions: 0,
      recommendations: [],
      checkedAt: now,
    },
    created_by: ownerId,
  });
  expect(brief.error, "seed brief").toBeNull();

  const analyzing = await service
    .from("projects")
    .update({ status: "analyzing" })
    .eq("id", projectId);
  expect(analyzing.error, "move project to analyzing").toBeNull();
  const ready = await service
    .from("projects")
    .update({ status: "awaiting_client_review" })
    .eq("id", projectId);
  expect(ready.error, "set project ready for submission").toBeNull();
}

test.beforeAll(async () => {
  service = createServiceClient(config);
  adminId = await createSyntheticStaff(adminAccount.email, adminAccount.name, "admin");
  developerId = await createSyntheticStaff(
    developerAccount.email,
    developerAccount.name,
    "developer",
  );
});

test.afterAll(async () => {
  if (!service) return;
  const userIds = new Set(createdUserIds);
  if (createdProjectIds.length > 0) {
    const owners = await service
      .from("projects")
      .select("user_id")
      .in("id", createdProjectIds);
    for (const row of owners.data ?? []) userIds.add(row.user_id as string);
    await service
      .from("email_notifications")
      .delete()
      .in("project_id", createdProjectIds);
    await service
      .from("project_submissions")
      .delete()
      .in("project_id", createdProjectIds);
    await service.from("projects").delete().in("id", createdProjectIds);
  }
  await service
    .from("email_notifications")
    .delete()
    .in("recipient_email", [adminAccount.email, developerAccount.email]);
  await deleteTestUsers(service, Array.from(userIds));
});

test("guest project persists and other guests cannot read or mutate it", async ({ browser }) => {
  test.setTimeout(180_000);
  const guestA = await newGuestContext(browser);
  const pageErrors: string[] = [];
  guestA.page.on("pageerror", (error) => pageErrors.push(error.message));

  await expect(guestA.page.getByText("Guest workspace")).toBeVisible({ timeout: 30_000 });
  const { id } = await createGuestProject(guestA.context);

  await guestA.page.goto(`/projects/${id}`, { waitUntil: "networkidle" });
  await expect(guestA.page.getByRole("heading", { name: projectTitle }).first()).toBeVisible({
    timeout: 30_000,
  });
  await guestA.page.reload({ waitUntil: "networkidle" });
  await expect(guestA.page.getByRole("heading", { name: projectTitle }).first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(guestA.page.getByText("Guest workspace")).toBeVisible();
  expect(pageErrors).toEqual([]);

  const guestB = await newGuestContext(browser);
  const foreignPage = await guestB.page.goto(`/projects/${id}`, { waitUntil: "networkidle" });
  expect(foreignPage?.status()).toBeLessThan(500);
  await expect(guestB.page.getByText("Project not found").first()).toBeVisible({
    timeout: 30_000,
  });

  const getResponse = await guestB.context.request.get(`/api/projects/${id}`);
  expect([403, 404]).toContain(getResponse.status());
  const patchResponse = await guestB.context.request.patch(`/api/projects/${id}`, {
    data: { title: "Foreign guest tamper attempt" },
  });
  expect([403, 404]).toContain(patchResponse.status());
  const deleteResponse = await guestB.context.request.delete(`/api/projects/${id}`);
  expect([403, 404]).toContain(deleteResponse.status());
  const pdfResponse = await guestB.context.request.get(`/api/projects/${id}/brief/pdf`);
  expect([403, 404]).toContain(pdfResponse.status());
  const ownerResponse = await guestA.context.request.get(`/api/projects/${id}`);
  expect(ownerResponse.status()).toBe(200);

  await guestB.context.close();
  await guestA.context.close();
});

test("admin signs in and mutates a guest project through assignment, handover, status and notes", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const guest = await newGuestContext(browser);
  const { id, ownerId } = await createGuestProject(guest.context);
  await seedSubmissionReady(id, ownerId);

  const submitResponse = await guest.context.request.post(`/api/projects/${id}/submit`, {
    data: {
      briefReviewed: true,
      unresolvedUnderstood: true,
      scopeConfirmed: true,
    },
  });
  expect(submitResponse.status(), "guest submits project for review").toBe(200);
  const submittedRow = await service.from("projects").select("status").eq("id", id).single();
  expect(submittedRow.data?.status).toBe("submitted_for_review");

  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const adminPage = await adminContext.newPage();
  const adminPageErrors: string[] = [];
  adminPage.on("pageerror", (error) => adminPageErrors.push(error.message));
  await signInAdminViaUi(adminPage, adminAccount.email);

  await adminPage.goto("/admin/projects", { waitUntil: "networkidle" });
  const projectLink = adminPage.getByRole("link", { name: projectTitle }).first();
  await expect(projectLink).toBeVisible({ timeout: 30_000 });
  await projectLink.click();
  await adminPage.waitForURL(new RegExp(`/admin/projects/${id}$`), { timeout: 30_000 });
  await expect(adminPage.getByRole("heading", { name: projectTitle }).first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(adminPage.getByText("Guest user").first()).toBeVisible({ timeout: 30_000 });

  // Assign developer through the admin UI.
  await adminPage.locator("#assign-developer").selectOption(developerId);
  await adminPage.getByRole("button", { name: "Assign developer" }).click();
  await expect(adminPage.locator("p[role='status']")).toContainText("Developer assigned", {
    timeout: 30_000,
  });
  const assignedRow = await service
    .from("projects")
    .select("assigned_developer_id")
    .eq("id", id)
    .single();
  expect(assignedRow.data?.assigned_developer_id).toBe(developerId);

  // Accept the submitted handover through the admin UI.
  const handoverResponsePromise = adminPage.waitForResponse(
    (response) =>
      response.url().includes(`/api/admin/projects/${id}/handover`) &&
      response.request().method() === "POST",
    { timeout: 60_000 },
  );
  await adminPage.getByRole("button", { name: "Accept", exact: true }).click();
  const handoverResponse = await handoverResponsePromise;
  expect(handoverResponse.status()).toBe(200);
  const acceptedRow = await service.from("projects").select("status").eq("id", id).single();
  expect(acceptedRow.data?.status).toBe("accepted");

  // Move the accepted project to in development.
  await adminPage.locator("#project-status").selectOption("in_development");
  await adminPage.getByRole("button", { name: "Update status" }).click();
  await expect(adminPage.locator("p[role='status']")).toContainText("Status updated", {
    timeout: 30_000,
  });
  const statusRow = await service.from("projects").select("status").eq("id", id).single();
  expect(statusRow.data?.status).toBe("in_development");

  // Add an internal admin note through the UI.
  const noteResponsePromise = adminPage.waitForResponse(
    (response) =>
      response.url().includes(`/api/admin/projects/${id}/notes`) &&
      response.request().method() === "POST",
    { timeout: 30_000 },
  );
  await adminPage.getByPlaceholder("Add a private note…").fill(internalNote);
  await adminPage.getByRole("button", { name: "Add", exact: true }).click();
  const noteResponse = await noteResponsePromise;
  expect(noteResponse.status()).toBe(201);
  const noteRows = await service
    .from("developer_notes")
    .select("body")
    .eq("project_id", id);
  expect((noteRows.data ?? []).some((row) => row.body === internalNote)).toBe(true);

  // The guest sees the accepted status and assigned developer.
  await guest.page.goto(`/projects/${id}`, { waitUntil: "networkidle" });
  const guestText = await guest.page.locator("body").innerText();
  expect(guestText).toContain("In development");
  // The guest UI does not render the assigned developer's name, but the API
  // response below confirms the assignment was recorded for this project.
  const guestProject = await guest.context.request.get(`/api/projects/${id}`);
  const guestBody = (await guestProject.json()) as {
    data?: { status?: string; assignedDeveloperId?: string };
  };
  expect(guestBody.data?.status).toBe("in_development");
  expect(guestBody.data?.assignedDeveloperId).toBe(developerId);
  expect(adminPageErrors).toEqual([]);

  // Admin logout ends the session and blocks admin APIs.
  await adminPage.goto("/admin", { waitUntil: "networkidle" });
  await adminPage.getByRole("button", { name: "Admin profile" }).click();
  const logoutResponsePromise = adminPage.waitForResponse(
    (response) =>
      response.url().includes("/api/auth/logout") && response.request().method() === "POST",
    { timeout: 30_000 },
  );
  await adminPage.getByRole("button", { name: "Logout" }).click();
  expect((await logoutResponsePromise).status()).toBe(200);
  await adminPage.waitForURL(/\/admin\/login/, { timeout: 30_000 });
  const afterLogout = await adminContext.request.get("/api/admin/projects");
  expect(afterLogout.status()).toBe(401);

  await adminContext.close();
  await guest.context.close();
});

test("guest and non-admin sessions cannot call admin mutation APIs", async ({ browser }) => {
  test.setTimeout(180_000);
  const guestA = await newGuestContext(browser);
  const { id } = await createGuestProject(guestA.context, `${projectTitle} security`);
  const guestB = await newGuestContext(browser);

  const mutationCalls: Array<{
    method: "GET" | "PATCH" | "POST";
    path: string;
    data?: unknown;
  }> = [
    { method: "GET", path: "/api/admin/projects" },
    { method: "GET", path: `/api/admin/projects/${id}` },
    { method: "GET", path: "/api/admin/clients" },
    { method: "GET", path: "/api/admin/users" },
    { method: "GET", path: "/api/admin/notifications" },
    {
      method: "PATCH",
      path: `/api/admin/projects/${id}/status`,
      data: { status: "completed" },
    },
    {
      method: "PATCH",
      path: `/api/admin/projects/${id}/assignment`,
      data: { developerId },
    },
    {
      method: "POST",
      path: `/api/admin/projects/${id}/notes`,
      data: { body: "unauthorized note" },
    },
    {
      method: "POST",
      path: `/api/admin/projects/${id}/handover`,
      data: { decision: "accepted" },
    },
    {
      method: "PATCH",
      path: `/api/admin/users/${developerId}/role`,
      data: { role: "admin" },
    },
  ];
  for (const call of mutationCalls) {
    const response =
      call.method === "GET"
        ? await guestB.context.request.get(call.path)
        : call.method === "PATCH"
          ? await guestB.context.request.patch(call.path, { data: call.data })
          : await guestB.context.request.post(call.path, { data: call.data });
    expect(response.status(), `${call.method} ${call.path} as guest`).toBe(403);
  }

  // Guest cannot edit admin-managed project fields.
  const patchAttempt = await guestA.context.request.patch(`/api/projects/${id}`, {
    data: {
      title: "Guest changes title with admin fields",
      status: "completed",
      assigned_developer_id: developerId,
      user_id: developerId,
    },
  });
  // Admin-managed fields are rejected; only client-editable fields are accepted.
  expect(patchAttempt.status()).toBe(403);
  const unchanged = await service
    .from("projects")
    .select("status, assigned_developer_id, user_id")
    .eq("id", id)
    .single();
  expect(unchanged.data?.status).toBe("draft");
  expect(unchanged.data?.assigned_developer_id).toBeNull();
  expect(unchanged.data?.user_id).not.toBe(developerId);

  // Guest admin pages redirect to admin login.
  await guestA.page.goto("/admin/notifications", { waitUntil: "networkidle" });
  await guestA.page.waitForURL(/\/admin\/login/, { timeout: 30_000 });

  // Unauthenticated requests and direct anon REST reads stay blocked.
  const unauth = await browser.newContext();
  const unauthAdmin = await unauth.request.get("/api/admin/projects");
  expect(unauthAdmin.status()).toBe(401);
  const anon = createAnonClient(config);
  const anonProjects = await anon.from("projects").select("id").limit(5);
  expect(anonProjects.data ?? []).toEqual([]);
  await unauth.close();

  // Non-admin developer accounts cannot sign in to the admin portal.
  const devContext = await browser.newContext();
  const devPage = await devContext.newPage();
  await devPage.goto("/admin/login", { waitUntil: "networkidle" });
  await waitForHydration(devPage, "#auth-email");
  await devPage.locator("#auth-email").fill(developerAccount.email);
  await devPage.locator("#auth-password").fill(PASSWORD);
  await devPage.getByRole("button", { name: "Sign in to Admin" }).click();
  await expect(
    devPage
      .getByRole("alert")
      .filter({ hasText: "Admin access requires an administrator account." }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(devPage).toHaveURL(/\/admin\/login$/);
  const devApi = await devContext.request.get("/api/admin/projects");
  expect(devApi.status()).toBe(401);
  await devContext.close();

  await guestB.context.close();
  await guestA.context.close();
});

test("guest and admin pages render on desktop and mobile viewports", async ({ browser }) => {
  test.setTimeout(180_000);
  const guest = await newGuestContext(browser);
  const { id } = await createGuestProject(guest.context, `${projectTitle} responsive`);

  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const adminPage = await adminContext.newPage();
  await signInAdminViaUi(adminPage, adminAccount.email);

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await guest.page.setViewportSize(viewport);
    await adminPage.setViewportSize(viewport);
    for (const route of [`/dashboard`, `/projects/${id}`]) {
      const response = await guest.page.goto(route, { waitUntil: "networkidle" });
      expect(response?.status(), `guest ${route} at ${viewport.width}px`).toBe(200);
      expect((await guest.page.locator("body").innerText()).length).toBeGreaterThan(20);
    }
    for (const route of ["/admin", "/admin/projects", `/admin/projects/${id}`]) {
      const response = await adminPage.goto(route, { waitUntil: "networkidle" });
      expect(response?.status(), `admin ${route} at ${viewport.width}px`).toBe(200);
      expect((await adminPage.locator("body").innerText()).length).toBeGreaterThan(20);
    }
  }

  await adminContext.close();
  await guest.context.close();
});
