import crypto from "node:crypto";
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
 * Customer and admin E2E journeys for Briefly AI (local stack only).
 *
 * Covers registration, database persistence, login, session refresh, dashboard,
 * project create/edit/delete, workspace tabs, logout and protected routes.
 * Admin journeys cover login, dashboard, navigation, clients, registered users,
 * project visibility, authorization checks and logout.
 *
 * All accounts use synthetic @example.test emails and are removed afterwards.
 */

loadLocalEnv();
const config = getLocalSupabaseConfig();
assertLocalSupabaseUrl(config.url);

const PASSWORD = "LocalTest123!";
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const CUSTOMER = {
  name: "QA Customer",
  email: `qa-customer-${SUFFIX}@example.test`,
  phone: "+15550103001",
  company: `QA Customer Co ${SUFFIX}`,
  password: PASSWORD,
};
const ADMIN = {
  name: "QA Admin",
  email: `qa-admin-${SUFFIX}@example.test`,
  password: PASSWORD,
};

interface SeededWorkspace {
  projectId: string;
  title: string;
  requirementTitle: string;
  questionText: string;
  gapTitle: string;
  briefSummary: string;
  activityTitle: string;
}

let service: SupabaseClient;
let customerId = "";
let adminId = "";
let workspaceSeed: SeededWorkspace | null = null;
const createdUserIds: string[] = [];

function trackBrowserErrors(page: Page) {
  const records: string[] = [];
  page.on("pageerror", (error) => {
    records.push(`pageerror: ${error.message}`);
  });
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const location = message.location().url;
    records.push(`console: ${message.text()}${location ? ` @ ${location}` : ""}`);
  });
  return {
    expectNone(allowed: RegExp[] = []) {
      const unexpected = records.filter(
        (entry) => !allowed.some((pattern) => pattern.test(entry)),
      );
      expect(
        unexpected,
        `Unexpected browser console/page errors:\n${unexpected.join("\n")}`,
      ).toEqual([]);
    },
  };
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

async function signUpThroughUi(
  page: Page,
  input: { name: string; email: string; phone: string; company: string; password: string },
): Promise<void> {
  await page.goto("/signup");
  await waitForHydration(page, "#auth-name");
  await page.fill("#auth-name", input.name);
  await page.fill("#auth-email", input.email);
  await page.fill("#auth-phone", input.phone);
  await page.fill("#auth-company", input.company);
  await page.fill("#auth-password", input.password);
  await page.fill("#auth-confirm", input.password);
  await page.check("#auth-terms");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function signInThroughUi(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await waitForHydration(page, "#auth-email");
  await page.fill("#auth-email", email);
  await page.fill("#auth-password", password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function signOutThroughUi(page: Page): Promise<void> {
  await page.locator("details summary").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
}

async function ensureCustomerId(): Promise<string> {
  if (customerId) return customerId;
  const result = await service
    .from("profiles")
    .select("id")
    .eq("email", CUSTOMER.email)
    .maybeSingle();
  if (!result.data) {
    throw new Error("The registered QA customer was not found in local Supabase.");
  }
  customerId = result.data.id;
  if (!createdUserIds.includes(customerId)) createdUserIds.push(customerId);
  return customerId;
}

async function fillAdminLogin(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/admin/login");
  await waitForHydration(page, "#auth-email");
  await page.fill("#auth-email", email);
  await page.fill("#auth-password", password);
  await page.getByRole("button", { name: "Sign in to Admin" }).click();
}

async function seedWorkspaceData(ownerId: string): Promise<SeededWorkspace> {
  const projectId = crypto.randomUUID();
  const title = `Seeded QA Project ${SUFFIX}`;
  const requirementTitle = `Online ordering ${SUFFIX}`;
  const questionText = `Which city launches first ${SUFFIX}?`;
  const gapTitle = `Payment provider missing ${SUFFIX}`;
  const briefSummary = `Synthetic QA brief summary ${SUFFIX}.`;
  const activityTitle = `QA activity event ${SUFFIX}`;
  const now = new Date().toISOString();

  const insertedProject = await service.from("projects").insert({
    id: projectId,
    user_id: ownerId,
    title,
    description: "Synthetic project with saved workflow data for browser checks.",
    industry: "SaaS & Technology",
    initial_idea:
      "I want a customer ordering portal with online payment and delivery updates for local restaurants.",
    status: "awaiting_client_review",
  });
  expect(insertedProject.error, "insert seeded project").toBeNull();

  const membership = await service
    .from("project_members")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", ownerId)
    .maybeSingle();
  if (!membership.data) {
    const added = await service
      .from("project_members")
      .insert({ project_id: projectId, user_id: ownerId, role: "owner" });
    expect(added.error, "add owner membership").toBeNull();
  }

  const requirementId = crypto.randomUUID();
  const requirement = await service.from("requirements").insert({
    id: requirementId,
    project_id: projectId,
    code: "REQ-001",
    title: requirementTitle,
    description: "Customers can place orders online.",
    category: "functional",
    status: "confirmed",
    evidence: "Synthetic client input",
    source_type: "initial_input",
    approval_status: "approved",
    priority: "high",
  });
  expect(requirement.error, "insert requirement").toBeNull();

  const question = await service.from("questions").insert({
    id: crypto.randomUUID(),
    project_id: projectId,
    requirement_id: requirementId,
    question: questionText,
    reason: "Launch scope must be confirmed.",
    priority: "high",
    answer_type: "text",
    status: "open",
  });
  expect(question.error, "insert question").toBeNull();

  const gap = await service.from("project_gaps").insert({
    project_id: projectId,
    kind: "missing_information",
    title: gapTitle,
    description: "The idea does not state which payment provider is used.",
    severity: "high",
    impact: "Checkout cannot be scoped.",
    resolution: "Ask the client which provider to use.",
    status: "open",
  });
  expect(gap.error, "insert gap").toBeNull();

  const brief = await service.from("briefs").insert({
    project_id: projectId,
    version: 1,
    audit_status: "pass",
    created_by: ownerId,
    content: {
      executiveSummary: briefSummary,
      businessObjective: "Enable online ordering for local customers.",
      problemStatement: "Orders are currently taken by phone only.",
      targetUsers: ["Customers", "Restaurant staff"],
      scope: ["Online ordering"],
      outOfScope: ["Native mobile applications"],
      functionalRequirements: [
        {
          id: requirementId,
          code: "REQ-001",
          title: requirementTitle,
          description: "Customers can place orders online.",
          status: "confirmed",
          approvalStatus: "approved",
          priority: "high",
          evidence: "Synthetic client input",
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
    },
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
  });
  expect(brief.error, "insert brief").toBeNull();

  const event = await service.from("audit_events").insert({
    project_id: projectId,
    actor_id: ownerId,
    actor_role: "client",
    event_type: "project_created",
    title: activityTitle,
    detail: "Synthetic activity event for browser checks.",
    metadata: { source: "qa" },
  });
  expect(event.error, "insert audit event").toBeNull();

  return {
    projectId,
    title,
    requirementTitle,
    questionText,
    gapTitle,
    briefSummary,
    activityTitle,
  };
}

test.beforeAll(async () => {
  service = createServiceClient(config);
  const created = await service.auth.admin.createUser({
    email: ADMIN.email,
    password: ADMIN.password,
    email_confirm: true,
    user_metadata: { full_name: ADMIN.name },
  });
  expect(created.error, "create synthetic admin").toBeNull();
  adminId = created.data.user!.id;
  createdUserIds.push(adminId);
  const promoted = await service
    .from("profiles")
    .update({ role: "admin", full_name: ADMIN.name })
    .eq("id", adminId);
  expect(promoted.error, "promote synthetic admin").toBeNull();
});

test.afterAll(async () => {
  if (service) {
    // Deleting auth users cascades to profiles, projects and related rows.
    await deleteTestUsers(service, createdUserIds);
  }
});

test("public pages load and protected routes require sign-in", async ({ page }) => {
  const errors = trackBrowserErrors(page);

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Turn vague ideas into",
  );
  await expect(page.getByRole("link", { name: /Start Building/i }).first()).toBeVisible();

  await page.goto("/signup");
  await waitForHydration(page, "#auth-email");
  await expect(page.locator("#auth-name")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();

  await page.goto("/login");
  await waitForHydration(page, "#auth-email");
  await expect(page.locator("#auth-password")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();

  await page.goto("/verify-email");
  await expect(page.locator("#verify-email")).toBeVisible();

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);
  await page.goto("/projects/new");
  await expect(page).toHaveURL(/\/login\?next=%2Fprojects%2Fnew$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);

  const statuses = await page.evaluate(async () => {
    const projects = await fetch("/api/projects", { cache: "no-store" });
    const admin = await fetch("/api/admin/projects", { cache: "no-store" });
    return { projects: projects.status, admin: admin.status };
  });
  expect(statuses).toEqual({ projects: 401, admin: 401 });
  errors.expectNone([/status of 401/]);
});

test("signup validates required fields, email, phone, password and terms", async ({ page }) => {
  const errors = trackBrowserErrors(page);
  await page.goto("/signup");
  await waitForHydration(page, "#auth-name");

  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter your full name (at least 2 characters).")).toBeVisible();
  await expect(page.getByText("Enter your mobile number.")).toBeVisible();
  await expect(page.getByText("Enter your email address.")).toBeVisible();
  await expect(page.getByText("Enter your password.").first()).toBeVisible();
  await expect(page.getByText("Re-enter your password.")).toBeVisible();
  await expect(
    page.getByText("Confirm that you agree to create an account."),
  ).toBeVisible();

  await page.fill("#auth-name", "A");
  await page.fill("#auth-phone", "abc");
  await page.fill("#auth-email", "not-an-email");
  await page.fill("#auth-password", "short");
  await page.fill("#auth-confirm", "different");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter a valid mobile number.")).toBeVisible();
  await expect(
    page.getByText("Enter a valid email address, such as name@company.com."),
  ).toBeVisible();
  await expect(page.getByText("Use at least 8 characters.")).toBeVisible();
  await expect(page.getByText("Passwords do not match.")).toBeVisible();

  await page.fill("#auth-password", "onlyletters");
  await page.fill("#auth-confirm", "onlyletters");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Include at least one letter and one number.")).toBeVisible();
  errors.expectNone();
});

test("customer registration persists the account and supports login, refresh and logout", async ({
  page,
}) => {
  const errors = trackBrowserErrors(page);
  await signUpThroughUi(page, CUSTOMER);
  await expect(page.locator("details summary")).toContainText(CUSTOMER.name);

  const profileResult = await service
    .from("profiles")
    .select("id, full_name, email, phone, company, role")
    .eq("email", CUSTOMER.email)
    .maybeSingle();
  expect(profileResult.error).toBeNull();
  const profile = profileResult.data;
  expect(profile, "customer profile is persisted").toBeTruthy();
  expect(profile).not.toHaveProperty("password");
  expect(profile?.full_name).toBe(CUSTOMER.name);
  expect(profile?.email).toBe(CUSTOMER.email);
  expect(profile?.phone).toBe(CUSTOMER.phone);
  expect(profile?.company).toBe(CUSTOMER.company);
  expect(profile?.role).toBe("client");
  customerId = profile!.id;
  createdUserIds.push(customerId);

  const authUser = await service.auth.admin.getUserById(customerId);
  expect(authUser.error).toBeNull();
  expect(authUser.data.user?.email).toBe(CUSTOMER.email);
  expect(authUser.data.user?.email_confirmed_at).toBeTruthy();

  const sessionEmail = await page.evaluate(async () => {
    const response = await fetch("/api/auth/session", { cache: "no-store" });
    const body = await response.json();
    return body?.data?.user?.email ?? null;
  });
  expect(sessionEmail).toBe(CUSTOMER.email);

  await page.reload();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator("details summary")).toContainText(CUSTOMER.email);

  await signOutThroughUi(page);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);
  const afterLogout = await page.evaluate(async () => {
    const response = await fetch("/api/projects", { cache: "no-store" });
    return response.status;
  });
  expect(afterLogout).toBe(401);

  await page.goto("/login");
  await waitForHydration(page, "#auth-email");
  await page.fill("#auth-email", CUSTOMER.email);
  await page.fill("#auth-password", "WrongPassword123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Email or password is incorrect." }),
  ).toBeVisible();

  await page.fill("#auth-password", CUSTOMER.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.reload();
  await expect(page.locator("details summary")).toContainText(CUSTOMER.email);
  await signOutThroughUi(page);
  errors.expectNone([/status of 401/]);
});

test("duplicate customer email shows a safe error", async ({ page }) => {
  await ensureCustomerId();
  const errors = trackBrowserErrors(page);
  await page.goto("/signup");
  await waitForHydration(page, "#auth-name");
  await page.fill("#auth-name", "Duplicate Customer");
  await page.fill("#auth-email", CUSTOMER.email);
  await page.fill("#auth-phone", "+15550103002");
  await page.fill("#auth-company", "Duplicate Co");
  await page.fill("#auth-password", PASSWORD);
  await page.fill("#auth-confirm", PASSWORD);
  await page.check("#auth-terms");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "We could not create that account. Try signing in instead." }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/signup$/);

  const countResult = await service
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("email", CUSTOMER.email);
  expect(countResult.count).toBe(1);
  errors.expectNone([/status of 400/]);
});

test("login validation and wrong credentials show safe messages", async ({ page }) => {
  const errors = trackBrowserErrors(page);
  await page.goto("/login");
  await waitForHydration(page, "#auth-email");

  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Enter your email address.")).toBeVisible();
  await expect(page.getByText("Enter your password.")).toBeVisible();

  await page.fill("#auth-email", "bad-email");
  await page.fill("#auth-password", "somepassword");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByText("Enter a valid email address, such as name@company.com."),
  ).toBeVisible();

  await page.fill("#auth-email", CUSTOMER.email);
  await page.fill("#auth-password", "StillWrong123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Email or password is incorrect." }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  errors.expectNone([/status of 401/]);
});

test("customer creates, edits and deletes a project in the browser", async ({ page }) => {
  await ensureCustomerId();
  const errors = trackBrowserErrors(page);
  await signInThroughUi(page, CUSTOMER.email, CUSTOMER.password);
  await expect(page.getByText("No projects yet").first()).toBeVisible();

  await page.getByRole("link", { name: "Create New Project" }).first().click();
  await expect(page).toHaveURL(/\/projects\/new$/);
  await waitForHydration(page, "#project-title");

  const title = `QA Project ${SUFFIX}`;
  const description = "Synthetic QA project for browser CRUD checks.";
  await page.fill("#project-title", title);
  await page.fill("#project-description", description);
  await page.fill(
    "#project-initialIdea",
    "Build a simple customer ordering portal with email login, card payment and delivery updates for local restaurants.",
  );
  await page.getByRole("button", { name: "Analyse idea & create project" }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/, { timeout: 120_000 });
  const projectId = new URL(page.url()).pathname.split("/").pop()!;
  await expect(page.getByRole("heading", { level: 1 })).toContainText(title);

  const stored = await service
    .from("projects")
    .select("id, title, description, user_id")
    .eq("id", projectId)
    .maybeSingle();
  expect(stored.error).toBeNull();
  expect(stored.data?.title).toBe(title);
  expect(stored.data?.user_id).toBe(customerId);

  const auditRows = await service
    .from("audit_events")
    .select("event_type")
    .eq("project_id", projectId)
    .eq("event_type", "project_created");
  expect(auditRows.error).toBeNull();
  expect((auditRows.data ?? []).length).toBeGreaterThan(0);

  const updatedTitle = `${title} Updated`;
  await page.getByRole("button", { name: "Edit project" }).click();
  const editDialog = page.getByRole("dialog", { name: "Edit project" });
  await expect(editDialog).toBeVisible();
  await editDialog.locator("#edit-project-title").fill(updatedTitle);
  await editDialog
    .locator("#edit-project-description")
    .fill("Updated description saved from the browser.");
  await editDialog.getByRole("button", { name: "Save changes" }).click();
  await expect(editDialog).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(updatedTitle);

  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(updatedTitle);
  const edited = await service
    .from("projects")
    .select("title, description")
    .eq("id", projectId)
    .maybeSingle();
  expect(edited.data?.title).toBe(updatedTitle);
  expect(edited.data?.description).toBe("Updated description saved from the browser.");

  await page.getByRole("button", { name: "Delete project" }).click();
  const deleteDialog = page.getByRole("dialog", { name: "Delete project" });
  await expect(deleteDialog).toBeVisible();
  await deleteDialog.getByRole("button", { name: "Delete permanently" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("No projects yet").first()).toBeVisible();

  const gone = await service.from("projects").select("id").eq("id", projectId).maybeSingle();
  expect(gone.data).toBeNull();
  await signOutThroughUi(page);
  errors.expectNone();
});

test("customer workspace shows saved requirements, questions, risks, brief and activity after reload", async ({
  page,
}) => {
  const ownerId = await ensureCustomerId();
  workspaceSeed = await seedWorkspaceData(ownerId);
  const seeded = workspaceSeed;
  const errors = trackBrowserErrors(page);

  await signInThroughUi(page, CUSTOMER.email, CUSTOMER.password);
  await expect(page.getByText(seeded.title).first()).toBeVisible();

  await page.goto(`/projects/${seeded.projectId}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(seeded.title);
  const tabs = page.getByRole("navigation", { name: "Project workspace" });

  await tabs.getByRole("link", { name: /^Requirements/ }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${seeded.projectId}/requirements$`));
  await expect(page.getByText(seeded.requirementTitle).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText(seeded.requirementTitle).first()).toBeVisible();

  await tabs.getByRole("link", { name: /^Questions/ }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${seeded.projectId}/questions$`));
  await expect(page.getByText(seeded.questionText).first()).toBeVisible();

  await tabs.getByRole("link", { name: /^Risks & Gaps/ }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${seeded.projectId}/risks$`));
  await expect(page.getByText(seeded.gapTitle).first()).toBeVisible();

  await tabs.getByRole("link", { name: /^Review/ }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${seeded.projectId}/review$`));
  await expect(page.getByText(seeded.requirementTitle).first()).toBeVisible();

  await tabs.getByRole("link", { name: /^Project Brief/ }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${seeded.projectId}/brief$`));
  await expect(page.getByText(seeded.briefSummary).first()).toBeVisible();

  await tabs.getByRole("link", { name: /^Activity/ }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${seeded.projectId}/activity$`));
  await expect(page.getByText(seeded.activityTitle).first()).toBeVisible();

  await tabs.getByRole("link", { name: /^Conversation/ }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${seeded.projectId}/conversation$`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText(seeded.title);

  await page.goto("/dashboard");
  await expect(page.getByText(seeded.title).first()).toBeVisible();
  await signOutThroughUi(page);
  errors.expectNone();
});

test("admin signs in, reviews dashboard pages and registered users, then signs out", async ({
  page,
}) => {
  const ownerId = await ensureCustomerId();
  if (!workspaceSeed) workspaceSeed = await seedWorkspaceData(ownerId);
  const seeded = workspaceSeed;
  const errors = trackBrowserErrors(page);

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);

  await fillAdminLogin(page, ADMIN.email, ADMIN.password);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByText("Total Clients").first()).toBeVisible();
  await expect(page.getByText("Total Projects").first()).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Main navigation" });
  for (const label of [
    "Dashboard",
    "Clients",
    "Registered Users",
    "Submissions",
    "Projects",
    "Developers",
    "Notifications",
    "Settings",
  ]) {
    await expect(nav.getByRole("link", { name: label, exact: true })).toBeVisible();
  }
  await expect(nav.getByRole("link", { name: /Activity Logs/i })).toHaveCount(0);

  const adminApi = await page.evaluate(
    async ({ email, title }) => {
      const [clients, users, projects, userList] = await Promise.all([
        fetch("/api/admin/clients?pageSize=50", { cache: "no-store" }),
        fetch("/api/admin/registered-users?pageSize=50", { cache: "no-store" }),
        fetch("/api/admin/projects", { cache: "no-store" }),
        fetch("/api/admin/users", { cache: "no-store" }),
      ]);
      const usersBody = await users.text();
      const projectsBody = await projects.text();
      return {
        clientsStatus: clients.status,
        usersStatus: users.status,
        projectsStatus: projects.status,
        userListStatus: userList.status,
        hasCustomer: usersBody.includes(email),
        hasProject: projectsBody.includes(title),
      };
    },
    { email: CUSTOMER.email, title: seeded.title },
  );
  expect(adminApi.clientsStatus).toBe(200);
  expect(adminApi.usersStatus).toBe(200);
  expect(adminApi.projectsStatus).toBe(200);
  expect(adminApi.userListStatus).toBe(200);
  expect(adminApi.hasCustomer).toBe(true);
  expect(adminApi.hasProject).toBe(true);

  await nav.getByRole("link", { name: "Clients", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/clients$/);
  await expect(page.getByRole("heading", { name: "Client Directory" })).toBeVisible();
  const clientRow = page.locator("tr", { hasText: CUSTOMER.email }).first();
  await expect(clientRow).toBeVisible();
  await clientRow.getByRole("button", { name: "View details" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/clients/${customerId}$`));
  await expect(page.getByText(CUSTOMER.email).first()).toBeVisible();
  await expect(page.getByText(seeded.title).first()).toBeVisible();

  await page.goto("/admin/registered-users");
  await expect(page.getByRole("heading", { name: "Registered Users" })).toBeVisible();
  const userRow = page.locator("tr", { hasText: CUSTOMER.email }).first();
  await expect(userRow).toBeVisible();
  await expect(userRow.getByRole("button", { name: "View profile" })).toBeVisible();

  await page.goto("/admin/projects");
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
  await expect(page.getByText(seeded.title).first()).toBeVisible();
  await page.goto(`/admin/projects/${seeded.projectId}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(seeded.title);

  await page.goto("/admin/submissions");
  await expect(page.getByRole("heading", { name: "Submissions", exact: true })).toBeVisible();
  await page.goto("/admin/developers");
  await expect(page.getByRole("heading", { name: "Developers", exact: true })).toBeVisible();
  await page.goto("/admin/notifications");
  await expect(page.getByRole("heading", { name: "Email delivery" })).toBeVisible();
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();

  await page.goto("/admin");
  await page.reload();
  await expect(page.getByText("Total Clients").first()).toBeVisible();

  await page.getByRole("button", { name: "Admin profile" }).click();
  await page.getByRole("button", { name: "Logout" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
  const statusAfterLogout = await page.evaluate(async () => {
    const response = await fetch("/api/admin/projects", { cache: "no-store" });
    return response.status;
  });
  expect(statusAfterLogout).toBe(401);
  errors.expectNone([/status of 401/]);
});

test("admin portal rejects wrong credentials and non-admin accounts; customers cannot use admin routes", async ({
  page,
}) => {
  await ensureCustomerId();
  const errors = trackBrowserErrors(page);

  await fillAdminLogin(page, ADMIN.email, "WrongAdmin123!");
  await expect(
    page.getByRole("alert").filter({ hasText: "Email or password is incorrect." }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login$/);

  await page.fill("#auth-email", CUSTOMER.email);
  await page.fill("#auth-password", CUSTOMER.password);
  await page.getByRole("button", { name: "Sign in to Admin" }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({
        hasText:
          "This account is not authorized as an admin. Please use an authorized admin account.",
      }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login$/);

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/dashboard$/);
  const adminApiStatus = await page.evaluate(async () => {
    const response = await fetch("/api/admin/clients", { cache: "no-store" });
    return response.status;
  });
  expect(adminApiStatus).toBe(403);
  await signOutThroughUi(page);
  errors.expectNone([/status of 401/, /status of 403/]);
});
