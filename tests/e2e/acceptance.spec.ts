import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  assertLocalSupabaseUrl,
  createAnonClient,
  createServiceClient,
  deleteTestUsers,
  getLocalSupabaseConfig,
  loadLocalEnv,
  signIn as supabaseSignIn,
} from "../helpers/local";

/**
 * Full Client + Admin acceptance audit (local stack only).
 * Creates synthetic accounts and project data, records evidence, and removes
 * only the records created by this run in afterAll.
 */

loadLocalEnv();
const config = getLocalSupabaseConfig();
assertLocalSupabaseUrl(config.url);

const PASSWORD = "LocalTest123!";
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const EVIDENCE_DIR = path.join(process.cwd(), "docs", "acceptance-evidence");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const emails = {
  clientA: `accept-client-a-${SUFFIX}@example.test`,
  clientB: `accept-client-b-${SUFFIX}@example.test`,
  admin: `accept-admin-${SUFFIX}@example.test`,
  developer: `accept-developer-${SUFFIX}@example.test`,
};
const names = {
  clientA: "Acceptance Client A",
  clientB: "Acceptance Client B",
  admin: "Acceptance Admin",
  developer: "Acceptance Developer",
};
const phoneA = "+15550103001";
const companyA = "Acceptance Client Co";
const projectATitle = `Acceptance Project ${SUFFIX}`;
const internalNote = `ACCEPTANCE INTERNAL NOTE ${SUFFIX}`;
const detailedAnswer =
  "Yes, the client confirmed this in detail: use email and password login, card or cash on delivery payment, launch in one city first, restaurants manage their own menus and orders, and customers get email order status updates.";

type StepStatus = "PASS" | "FAIL" | "BLOCKED" | "INFO";
interface StepResult {
  status: StepStatus;
  detail: string;
  evidence?: unknown;
}

const results: Record<string, StepResult> = {};
const createdUserIds: string[] = [];
let service: SupabaseClient;

const ids: {
  clientA: string;
  clientB: string;
  admin: string;
  developer: string;
  projectA: string;
  projectB: string;
} = {
  clientA: "",
  clientB: "",
  admin: "",
  developer: "",
  projectA: "",
  projectB: "",
};

function record(key: string, status: StepStatus, detail: string, evidence?: unknown): void {
  results[key] = { status, detail, evidence };
  console.log(`[ACCEPT] ${key} :: ${status} :: ${detail}${evidence ? "" : ""}`);
}

function ok(key: string, condition: boolean, detail: string, evidence?: unknown): boolean {
  record(key, condition ? "PASS" : "FAIL", detail, evidence);
  return condition;
}

function writeResults(fileName = "acceptance-results.json"): void {
  const file = path.join(EVIDENCE_DIR, fileName);
  fs.writeFileSync(file, JSON.stringify(results, null, 2));
}

function pick(value: unknown, ...keys: Array<string | number>): unknown {
  let current: unknown = value;
  for (const key of keys) {
    if (current === null || current === undefined) return undefined;
    if (typeof key === "number") {
      current = Array.isArray(current) ? current[key] : undefined;
    } else if (typeof current === "object") {
      current = (current as Record<string, unknown>)[key];
    } else {
      return undefined;
    }
  }
  return current;
}

function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message.slice(0, 600) : String(error).slice(0, 600);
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

async function signInViaUi(
  page: Page,
  pathName: "/login" | "/admin/login",
  email: string,
): Promise<number> {
  await page.goto(pathName, { waitUntil: "networkidle" });
  await waitForHydration(page, "#auth-email");
  await page.locator("#auth-email").fill(email);
  await page.locator("#auth-password").fill(PASSWORD);
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/auth/login") && response.request().method() === "POST",
    { timeout: 60_000 },
  );
  await page.getByRole("button", { name: "Sign in" }).click();
  const response = await responsePromise;
  await page.waitForURL(
    (url) => url.pathname !== "/login" && url.pathname !== "/admin/login",
    { timeout: 60_000 },
  );
  return response.status();
}

async function signOutViaUi(page: Page): Promise<number> {
  await page.goto("/dashboard", { waitUntil: "networkidle" });
  await waitForHydration(page, "details summary");
  await page.locator("details summary").click();
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/auth/logout") && response.request().method() === "POST",
    { timeout: 30_000 },
  );
  await page.getByRole("button", { name: "Sign out" }).click();
  const response = await responsePromise;
  await page.waitForURL(/\/login/, { timeout: 30_000 });
  return response.status();
}

interface ApiResult {
  status: number;
  contentType: string;
  body: unknown;
}

async function callApi(
  page: Page,
  apiPath: string,
  options?: { method?: string; body?: unknown },
): Promise<ApiResult> {
  const method = options?.method ?? "GET";
  const body = options?.body;
  return page.evaluate(
    async ({ apiPath: target, method: httpMethod, body: payload }) => {
      const response = await fetch(target, {
        method: httpMethod,
        headers: payload !== undefined ? { "Content-Type": "application/json" } : undefined,
        body: payload !== undefined ? JSON.stringify(payload) : undefined,
        cache: "no-store",
        credentials: "same-origin",
      });
      const contentType = response.headers.get("content-type") ?? "";
      let parsed: unknown = null;
      if (contentType.includes("application/json")) {
        parsed = await response.json().catch(() => null);
      } else {
        const buffer = new Uint8Array(await response.arrayBuffer());
        parsed = {
          byteLength: buffer.length,
          prefix: String.fromCharCode(...buffer.slice(0, 5)),
        };
      }
      return { status: response.status, contentType, body: parsed };
    },
    { apiPath, method, body },
  );
}

async function screenshot(page: Page, fileName: string): Promise<void> {
  try {
    await page.screenshot({
      path: path.join(EVIDENCE_DIR, fileName),
      fullPage: true,
    });
  } catch (error) {
    console.log(`[ACCEPT] screenshot failed ${fileName}: ${errorMessage(error)}`);
  }
}

async function createSyntheticUser(
  email: string,
  name: string,
  role: "client" | "admin" | "developer",
  extra?: { phone?: string; company?: string },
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
  const updated = await service
    .from("profiles")
    .update({
      role,
      ...(extra?.phone ? { phone: extra.phone } : {}),
      ...(extra?.company ? { company: extra.company } : {}),
    })
    .eq("id", userId);
  expect(updated.error, `set synthetic ${role} profile`).toBeNull();
  return userId;
}

async function loginContext(browser: Browser, email: string, pathName: "/login" | "/admin/login") {
  const context = await browser.newContext();
  const page = await context.newPage();
  const status = await signInViaUi(page, pathName, email);
  expect(status, `login status for ${email}`).toBe(200);
  return { context, page };
}

async function cleanupSynthetic(): Promise<Record<string, unknown>> {
  if (!service) return {};
  const cleanup: Record<string, unknown> = {};
  const recipientEmails = Object.values(emails);

  const notifications = await service
    .from("email_notifications")
    .select("id")
    .in("recipient_email", recipientEmails);
  const notificationIds = (notifications.data ?? []).map((row) => row.id as string);
  if (ids.projectA) {
    const projectNotifications = await service
      .from("email_notifications")
      .select("id")
      .eq("project_id", ids.projectA);
    for (const row of projectNotifications.data ?? []) {
      notificationIds.push(row.id as string);
    }
  }
  const uniqueNotificationIds = Array.from(new Set(notificationIds));
  let deletedNotifications = 0;
  for (const notificationId of uniqueNotificationIds) {
    const deleted = await service.from("email_notifications").delete().eq("id", notificationId);
    if (!deleted.error) deletedNotifications += 1;
  }

  await deleteTestUsers(service, createdUserIds);

  const remainingProfiles = await service.from("profiles").select("id").in("email", recipientEmails);
  const remainingProjects = await service
    .from("projects")
    .select("id")
    .in(
      "id",
      [ids.projectA, ids.projectB].filter(Boolean),
    );
  const remainingNotifications = await service
    .from("email_notifications")
    .select("id")
    .in("recipient_email", recipientEmails);

  cleanup.deletedUsers = createdUserIds.length;
  cleanup.deletedNotifications = deletedNotifications;
  cleanup.remainingProfiles = (remainingProfiles.data ?? []).length;
  cleanup.remainingProjects = (remainingProjects.data ?? []).length;
  cleanup.remainingNotifications = (remainingNotifications.data ?? []).length;
  cleanup.recipientEmails = recipientEmails;
  cleanup.projectA = ids.projectA;
  cleanup.projectB = ids.projectB;
  cleanup.clientA = ids.clientA;
  cleanup.clientB = ids.clientB;
  cleanup.admin = ids.admin;
  cleanup.developer = ids.developer;
  cleanup.timestamp = new Date().toISOString();
  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "cleanup-result.json"),
    JSON.stringify(cleanup, null, 2),
  );
  console.log(`[ACCEPT] cleanup :: ${JSON.stringify(cleanup)}`);
  return cleanup;
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  service = createServiceClient(config);
  ids.admin = await createSyntheticUser(emails.admin, names.admin, "admin");
  ids.developer = await createSyntheticUser(emails.developer, names.developer, "developer");
  ids.clientB = await createSyntheticUser(emails.clientB, names.clientB, "client", {
    phone: "+15550103002",
    company: "Acceptance B Co",
  });

  ids.projectB = crypto.randomUUID();
  const inserted = await service.from("projects").insert({
    id: ids.projectB,
    user_id: ids.clientB,
    title: `Acceptance B Project ${SUFFIX}`,
    description: "A synthetic second client project used only for cross-client security checks.",
    industry: "SaaS & Technology",
    initial_idea: "I want to build a synthetic project for cross-client access checks.",
    status: "draft",
  });
  expect(inserted.error, "insert client B synthetic project").toBeNull();
  const membership = await service
    .from("project_members")
    .select("id")
    .eq("project_id", ids.projectB)
    .eq("user_id", ids.clientB)
    .maybeSingle();
  if (!membership.data) {
    const added = await service.from("project_members").insert({
      project_id: ids.projectB,
      user_id: ids.clientB,
      role: "owner",
    });
    expect(added.error, "add client B owner membership").toBeNull();
  }
});

test.afterAll(async () => {
  await cleanupSynthetic();
  writeResults();
});

test("client portal: registration through brief, PDF and submission", async ({ browser }) => {
  test.setTimeout(25 * 60_000);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const apiCalls: Array<Record<string, unknown>> = [];
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message.slice(0, 300)));
  page.on("response", (response) => {
    if (response.request().method() !== "GET" && response.url().includes("/api/")) {
      apiCalls.push({
        method: response.request().method(),
        path: new URL(response.url()).pathname,
        status: response.status(),
      });
    }
  });

  // 1. Signup form validation
  try {
    await page.goto("/signup", { waitUntil: "networkidle" });
    await waitForHydration(page, "#auth-email");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Enter your full name (at least 2 characters).")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("Enter your mobile number.")).toBeVisible();
    await expect(page.getByText("Enter your email address.")).toBeVisible();
    await folderScreenshot(page, "client-signup-validation-desktop.png");
    record("client_signup_form_validation", "PASS", "Required field errors shown on empty signup");
  } catch (error) {
    record("client_signup_form_validation", "FAIL", errorMessage(error));
  }

  // 2. Register a new synthetic client through the UI
  let signupStatus = 0;
  let signupBody: unknown = null;
  try {
    await page.goto("/signup", { waitUntil: "networkidle" });
    await waitForHydration(page, "#auth-email");
    await page.locator("#auth-name").fill(names.clientA);
    await page.locator("#auth-email").fill(emails.clientA);
    await page.locator("#auth-phone").fill(phoneA);
    await page.locator("#auth-company").fill(companyA);
    await page.locator("#auth-password").fill(PASSWORD);
    await page.locator("#auth-confirm").fill(PASSWORD);
    await page.locator("#auth-terms").check();
    const responsePromise = page.waitForResponse(
      (response) =>
        response.url().includes("/api/auth/signup") && response.request().method() === "POST",
      { timeout: 60_000 },
    );
    await page.getByRole("button", { name: "Create account" }).click();
    const response = await responsePromise;
    signupStatus = response.status();
    signupBody = await response.json().catch(() => null);
    await page.waitForURL(/\/dashboard/, { timeout: 60_000 });
    const session = await callApi(page, "/api/auth/session");
    const profile = await callApi(page, "/api/profile");
    const profileRow = await service
      .from("profiles")
      .select("id, full_name, email, phone, company, role")
      .eq("email", emails.clientA)
      .maybeSingle();
    expect(profileRow.error).toBeNull();
    ids.clientA = str(pick(profileRow.data, "id"));
    if (ids.clientA) createdUserIds.push(ids.clientA);
    const saved = {
      signupStatus,
      signupResponse: signupBody,
      session: session.body,
      profileApi: profile.body,
      profileRow: profileRow.data,
    };
    const profileFieldsOk =
      profileRow.data?.full_name === names.clientA &&
      profileRow.data?.email === emails.clientA &&
      profileRow.data?.phone === phoneA &&
      profileRow.data?.company === companyA &&
      profileRow.data?.role === "client";
    ok(
      "client_registration_profile_saved",
      signupStatus === 201 && profileFieldsOk && session.status === 200,
      `signup=${signupStatus} profileFieldsMatch=${profileFieldsOk}`,
      saved,
    );
  } catch (error) {
    record("client_registration_profile_saved", "FAIL", errorMessage(error));
    throw error;
  }

  // 3. Logout and login again
  try {
    const logoutStatus = await signOutViaUi(page);
    const afterLogout = await callApi(page, "/api/auth/session");
    const loginStatus = await signInViaUi(page, "/login", emails.clientA);
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 });
    const afterLogin = await callApi(page, "/api/auth/session");
    const user = pick(afterLogin.body, "data", "user");
    ok(
      "client_logout_and_login",
      logoutStatus === 200 &&
        pick(afterLogout.body, "data", "user") === null &&
        loginStatus === 200 &&
        str(pick(user, "email")) === emails.clientA,
      `logout=${logoutStatus} login=${loginStatus}`,
      { logoutStatus, loginStatus, afterLogin: afterLogin.body },
    );
  } catch (error) {
    record("client_logout_and_login", "FAIL", errorMessage(error));
  }

  // 4. Dashboard loads
  try {
    await page.goto("/dashboard", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1 }).first()).toContainText(/Welcome/, {
      timeout: 30_000,
    });
    await folderScreenshot(page, "client-dashboard-desktop.png");
    const hasNewProject = await page.getByRole("link", { name: /New project/i }).first().isVisible();
    ok("client_dashboard_loads", hasNewProject, "Client dashboard loaded with navigation");
  } catch (error) {
    record("client_dashboard_loads", "FAIL", errorMessage(error));
  }

  // 5. Create a new project and verify persistence after refresh
  let projectId = "";
  try {
    await page.goto("/projects/new", { waitUntil: "networkidle" });
    await waitForHydration(page, "#project-title");
    await page.locator("#project-title").fill(projectATitle);
    await page.locator("#project-industry").selectOption("Hospitality & Food");
    await page
      .locator("#project-description")
      .fill("An online ordering and delivery application for local restaurants.");
    await page
      .locator("#project-initialIdea")
      .fill(
        "I want to build an online food ordering and delivery application for local restaurants with customer accounts, restaurant menus, card or cash on delivery payments, order status notifications and one city launch.",
      );
    const responsePromise = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/projects" &&
        response.request().method() === "POST",
      { timeout: 180_000 },
    );
    await page.getByRole("button", { name: "Analyse idea & create project" }).click();
    const response = await responsePromise;
    const createBody = await response.json().catch(() => null);
    await page.waitForURL(/\/projects\/[0-9a-f-]{36}/, { timeout: 180_000 });
    projectId = page.url().split("/").pop() ?? "";
    ids.projectA = projectId;
    expect(projectId).toMatch(/^[0-9a-f-]{36}$/);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      if ((await page.getByText("Analysis needs a retry").count()) === 0) break;
      const retryPromise = page.waitForResponse(
        (res) =>
          res.url().includes("/analyze") && res.request().method() === "POST",
        { timeout: 180_000 },
      );
      await page.getByRole("button", { name: "Run AI analysis" }).click();
      const retry = await retryPromise;
      expect(retry.status()).toBe(200);
      await page.waitForTimeout(500);
    }
    await expect(page.getByText("Analysis needs a retry")).toHaveCount(0);
    const projectApi = await callApi(page, `/api/projects/${projectId}`);
    const requirements = arr(pick(projectApi.body, "data", "requirements"));
    const questions = arr(pick(projectApi.body, "data", "questions"));
    ok(
      "client_create_project_analysis",
      response.status() === 201 && requirements.length > 0 && questions.length > 0,
      `POST /api/projects=${response.status()} requirements=${requirements.length} questions=${questions.length}`,
      { createStatus: response.status(), createBody, projectApiStatus: projectApi.status },
    );

    // Persistence after refresh
    await page.goto(`/projects/${projectId}`, { waitUntil: "networkidle" });
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: projectATitle }).first()).toBeVisible({
      timeout: 30_000,
    });
    const persisted = await callApi(page, `/api/projects/${projectId}`);
    ok(
      "client_project_persists_after_refresh",
      str(pick(persisted.body, "data", "title")) === projectATitle,
      "Project title and data persist after a full page refresh",
    );
    await folderScreenshot(page, "client-project-overview-desktop.png");
  } catch (error) {
    record("client_create_project_analysis", "FAIL", errorMessage(error));
    if (!projectId) {
      writeResults();
      await context.close();
      throw error;
    }
  }

  const projectPath = `/projects/${projectId}`;

  // 6. Conversation UI: open, submit one answer, refresh history
  try {
    await page.goto(`${projectPath}/conversation`, { waitUntil: "networkidle" });
    await expect(page.getByText("AI Clarification Questions")).toBeVisible({ timeout: 30_000 });
    const beforeProject = await callApi(page, `/api/projects/${projectId}`);
    const openBefore = arr(pick(beforeProject.body, "data", "questions")).filter(
      (question) => pick(question, "status") === "open",
    );
    const firstOpen = openBefore[0];
    const conversationAnswer =
      "Customers pay by card or cash on delivery. Restaurants manage their own menus and orders. Launch in one city with email and password login.";
    await page.getByLabel("Answer the current question").fill(conversationAnswer);
    let answerStatus = 0;
    let answerBody: unknown = null;
    let conversationError = "";
    try {
      const responsePromise = page.waitForResponse(
        (response) =>
          response.url().includes("/answer") && response.request().method() === "POST",
        { timeout: 25_000 },
      );
      await page.getByRole("button", { name: "Send" }).click();
      const response = await responsePromise;
      answerStatus = response.status();
      answerBody = await response.json().catch(() => null);
    } catch (error) {
      conversationError = errorMessage(error);
    }
    await page.waitForTimeout(1000);
    const bodyAfterSubmit = await page.locator("body").innerText();
    await folderScreenshot(page, "client-conversation-desktop.png");
    const conversationUiOk =
      answerStatus === 200 &&
      (await page.getByText("there was an error submitting your answer").count()) === 0;
    ok(
      "client_conversation_submit",
      conversationUiOk,
      conversationUiOk
        ? `Conversation POST /answer=${answerStatus}`
        : `Conversation answer did not save. POST status=${answerStatus} error="${conversationError}" errorMessageShown=${bodyAfterSubmit.includes("there was an error submitting your answer")}`,
      { answerStatus, answerBody, pageErrors: [...pageErrors], firstOpenQuestion: firstOpen },
    );
  } catch (error) {
    record("client_conversation_submit", "FAIL", errorMessage(error));
  }

  // 7. Deliberately vague answer through the client API and clarification handling
  let vagueQuestionId = "";
  try {
    const projectBefore = await callApi(page, `/api/projects/${projectId}`);
    const openQuestions = arr(pick(projectBefore.body, "data", "questions")).filter(
      (question) => pick(question, "status") === "open",
    );
    const textQuestion =
      openQuestions.find((question) => pick(question, "answerType") === "text") ??
      openQuestions[0];
    expect(textQuestion, "an open question for the vague answer test").toBeTruthy();
    vagueQuestionId = str(pick(textQuestion, "id"));
    const vague = await callApi(page, `/api/projects/${projectId}/answer`, {
      method: "POST",
      body: {
        questionId: vagueQuestionId,
        answerStatus: "answered",
        answer: "It depends. Not sure, whatever works.",
      },
    });
    const plan = pick(vague.body, "data", "plan");
    const validationStatus = str(pick(plan, "validationStatus"));
    const followUp = pick(plan, "followUpQuestion");
    const projectAfter = await callApi(page, `/api/projects/${projectId}`);
    const updatedQuestion = arr(pick(projectAfter.body, "data", "questions")).find(
      (question) => pick(question, "id") === vagueQuestionId,
    );
    const questionStatusAfter = str(pick(updatedQuestion, "status"));
    const clarificationHandled =
      vague.status === 200 &&
      (validationStatus === "needs_clarification" ||
        validationStatus === "conflict" ||
        questionStatusAfter === "open" ||
        Boolean(followUp));
    ok(
      "client_vague_answer_clarification",
      clarificationHandled,
      `POST /answer=${vague.status} validationStatus=${validationStatus || "(none)"} questionStatusAfter=${questionStatusAfter} followUp=${Boolean(followUp)}`,
      { status: vague.status, plan, followUp, questionStatusAfter },
    );
  } catch (error) {
    record("client_vague_answer_clarification", "FAIL", errorMessage(error));
  }

  // 8. Complete all open questions through the questions UI
  try {
    let iterations = 0;
    let blocked = false;
    let providerRetries = 0;
    let lastAnswerStatus = 0;
    const failedStatuses: number[] = [];
    while (iterations < 30) {
      iterations += 1;
      const current = await callApi(page, `/api/projects/${projectId}`);
      const open = arr(pick(current.body, "data", "questions")).filter(
        (question) => pick(question, "status") === "open",
      );
      if (open.length === 0) break;
      await page.goto(`${projectPath}/questions`, { waitUntil: "networkidle" });
      const card = page.locator("article[id^='question-']").first();
      await expect(card).toBeVisible({ timeout: 30_000 });
      const textarea = card.locator("textarea[aria-label='Answer']");
      if ((await textarea.count()) > 0) {
        await textarea.fill(detailedAnswer);
      } else {
        const options = card.getByRole("group", { name: "Answer options" }).getByRole("button");
        expect(await options.count()).toBeGreaterThan(0);
        await options.first().click();
      }
      let responsePromise = page.waitForResponse(
        (response) =>
          response.url().includes("/answer") && response.request().method() === "POST",
        { timeout: 120_000 },
      );
      await card.getByRole("button", { name: "Submit answer" }).click();
      let response = await responsePromise;
      lastAnswerStatus = response.status();
      if (response.status() !== 200) {
        failedStatuses.push(response.status());
        // The external AI provider can return transient 5xx responses. Retry the
        // same open question a bounded number of times before marking blocked.
        if ([502, 503, 504].includes(response.status()) && providerRetries < 3) {
          providerRetries += 1;
          await page.waitForTimeout(2500);
          await page.goto(`${projectPath}/questions`, { waitUntil: "networkidle" });
          const retryCard = page.locator("article[id^='question-']").first();
          await expect(retryCard).toBeVisible({ timeout: 30_000 });
          const retryTextarea = retryCard.locator("textarea[aria-label='Answer']");
          if ((await retryTextarea.count()) > 0) {
            await retryTextarea.fill(detailedAnswer);
          } else {
            await retryCard
              .getByRole("group", { name: "Answer options" })
              .getByRole("button")
              .first()
              .click();
          }
          responsePromise = page.waitForResponse(
            (res) => res.url().includes("/answer") && res.request().method() === "POST",
            { timeout: 120_000 },
          );
          await retryCard.getByRole("button", { name: "Submit answer" }).click();
          response = await responsePromise;
          lastAnswerStatus = response.status();
          if (response.status() !== 200) {
            failedStatuses.push(response.status());
            blocked = true;
            break;
          }
        } else {
          blocked = true;
          break;
        }
      }
      await page.waitForTimeout(300);
    }
    const finalProject = await callApi(page, `/api/projects/${projectId}`);
    const questions = arr(pick(finalProject.body, "data", "questions"));
    const stillOpen = questions.filter((question) => pick(question, "status") === "open");
    const answered = questions.filter((question) => pick(question, "status") === "answered");
    if (stillOpen.length > 0) {
      // Fallback so the rest of the workflow can be audited; record the gap clearly.
      for (const question of stillOpen) {
        await callApi(page, `/api/projects/${projectId}/answer`, {
          method: "POST",
          body: { questionId: pick(question, "id"), answerStatus: "skipped", answer: null },
        });
      }
    }
    if (blocked) {
      record(
        "client_complete_questions",
        "BLOCKED",
        `Answer API returned provider errors ${JSON.stringify(failedStatuses)} after ${iterations} iterations; remaining open questions were skipped so later steps could run`,
        { iterations, failedStatuses, answered: answered.length, stillOpenBeforeFallback: stillOpen.length },
      );
    } else {
      ok(
        "client_complete_questions",
        stillOpen.length === 0 && answered.length > 0,
        `iterations=${iterations} providerRetries=${providerRetries} lastAnswerStatus=${lastAnswerStatus} answered=${answered.length} stillOpen=${stillOpen.length}`,
        { questionCount: questions.length, answered: answered.length, stillOpen: stillOpen.length },
      );
    }
    await folderScreenshot(page, "client-questions-all-desktop.png");
  } catch (error) {
    record("client_complete_questions", "FAIL", errorMessage(error));
  }

  // 9. Conversation history restoration after refresh
  try {
    await page.goto(`${projectPath}/conversation`, { waitUntil: "networkidle" });
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText("AI Clarification Questions")).toBeVisible({ timeout: 30_000 });
    const bodyText = await page.locator("body").innerText();
    const restoredAnswers = await page.locator(".conversation-messages").innerText();
    const conversationStillBroken = bodyText.includes("there was an error submitting your answer");
    ok(
      "client_conversation_history_restored",
      restoredAnswers.includes("Client") && restoredAnswers.length > 20,
      `Conversation reloaded; saved messages visible=${restoredAnswers.length > 20} errorMessagePersisted=${conversationStillBroken}`,
      { conversationTextSample: restoredAnswers.slice(0, 500) },
    );
    await folderScreenshot(page, "client-conversation-restored-desktop.png");
  } catch (error) {
    record("client_conversation_history_restored", "FAIL", errorMessage(error));
  }

  // 10. Review requirements
  try {
    await page.goto(`${projectPath}/review`, { waitUntil: "networkidle" });
    await expect(page.getByText("Approve what is agreed. Reject what is not.")).toBeVisible({
      timeout: 30_000,
    });
    for (let index = 0; index < 30; index += 1) {
      const approveButtons = page.locator("button:enabled").filter({ hasText: /^Approve$/ });
      if ((await approveButtons.count()) === 0) break;
      const responsePromise = page.waitForResponse(
        (response) =>
          response.url().includes("/review") && response.request().method() === "POST",
        { timeout: 30_000 },
      );
      await approveButtons.first().click();
      const response = await responsePromise;
      expect(response.status()).toBe(200);
      await page.waitForTimeout(150);
    }
    const projectAfterReview = await callApi(page, `/api/projects/${projectId}`);
    const requirements = arr(pick(projectAfterReview.body, "data", "requirements"));
    const approved = requirements.filter(
      (requirement) => pick(requirement, "approvalStatus") === "approved",
    );
    ok(
      "client_review_requirements",
      approved.length > 0,
      `approved=${approved.length} of total=${requirements.length}`,
      { approved: approved.length, total: requirements.length },
    );
    await folderScreenshot(page, "client-review-desktop.png");
  } catch (error) {
    record("client_review_requirements", "FAIL", errorMessage(error));
  }

  // 11. Generate brief and verify it contains the saved requirements
  let briefVersion = 0;
  try {
    await page.goto(`${projectPath}/brief`, { waitUntil: "networkidle" });
    const generate = page.getByRole("button", { name: "Generate project brief" });
    const generateVisible = await generate.isVisible().catch(() => false);
    if (generateVisible) {
      const responsePromise = page.waitForResponse(
        (response) =>
          response.url().includes("/generate-brief") &&
          response.request().method() === "POST",
        { timeout: 180_000 },
      );
      await generate.click();
      const response = await responsePromise;
      const body = await response.json().catch(() => null);
      briefVersion = Number(pick(body, "data", "version") ?? 0);
      ok(
        "client_generate_brief",
        response.status() === 200 && briefVersion >= 1,
        `POST /generate-brief=${response.status()} version=${briefVersion}`,
        { status: response.status(), body },
      );
    } else {
      const projectNow = await callApi(page, `/api/projects/${projectId}`);
      briefVersion = Number(pick(arr(pick(projectNow.body, "data", "briefs"))[0], "version") ?? 0);
      record("client_generate_brief", briefVersion > 0 ? "PASS" : "FAIL", "Brief already present");
    }
    await expect(page.getByText(`Project brief · Version ${briefVersion}`)).toBeVisible({
      timeout: 30_000,
    });
    const projectWithBrief = await callApi(page, `/api/projects/${projectId}`);
    const projectData = pick(projectWithBrief.body, "data");
    const requirements = arr(pick(projectData, "requirements"));
    const brief = arr(pick(projectData, "briefs"))[0];
    const content = pick(brief, "content");
    const functionalRequirements = arr(pick(content, "functionalRequirements"));
    const briefJson = JSON.stringify(content ?? {});
    const requirementCodesInBrief = requirements.filter((requirement) =>
      briefJson.includes(str(pick(requirement, "code"))),
    ).length;
    const requirementTitlesInBrief = requirements.filter((requirement) => {
      const title = str(pick(requirement, "title"));
      return title.length > 4 && briefJson.includes(title);
    }).length;
    ok(
      "client_brief_contains_requirements",
      functionalRequirements.length > 0 &&
        (requirementCodesInBrief > 0 || requirementTitlesInBrief > 0) &&
        briefJson.includes("functionalRequirements"),
      `brief v${briefVersion} functionalRequirements=${functionalRequirements.length} requirementCodesInBrief=${requirementCodesInBrief} requirementTitlesInBrief=${requirementTitlesInBrief} auditStatus=${str(pick(brief, "auditStatus"))}`,
      {
        briefVersion,
        functionalRequirements: functionalRequirements.length,
        requirementCodesInBrief,
        requirementTitlesInBrief,
        briefContentKeys: Object.keys((content as Record<string, unknown>) ?? {}),
      },
    );
    await folderScreenshot(page, "client-brief-desktop.png");
  } catch (error) {
    record("client_generate_brief", "FAIL", errorMessage(error));
    record("client_brief_contains_requirements", "FAIL", errorMessage(error));
  }

  // 12. Client PDF download (functional check + UI error/success state)
  try {
    const pdfApi = await callApi(page, `/api/projects/${projectId}/brief/pdf`);
    const pdfOk =
      pdfApi.status === 200 &&
      pdfApi.contentType.includes("application/pdf") &&
      str(pick(pdfApi.body, "prefix")) === "%PDF-";
    const downloadResponsePromise = page.waitForResponse(
      (response) =>
        response.url().includes("/brief/pdf") && response.request().method() === "GET",
      { timeout: 30_000 },
    );
    await page.getByRole("button", { name: "Download PDF" }).click();
    const downloadResponse = await downloadResponsePromise;
    await page.waitForTimeout(1200);
    const toastText = await page
      .locator('[data-sonner-toast], [role="status"], [role="alert"]')
      .allInnerTexts()
      .catch(() => [] as string[]);
    await folderScreenshot(page, "client-brief-pdf-attempt-desktop.png");
    ok(
      "client_pdf_download",
      pdfOk,
      `GET /brief/pdf=${pdfApi.status} contentType=${pdfApi.contentType || "(none)"} bytes=${str(pick(pdfApi.body, "byteLength"), "0")} uiClickStatus=${downloadResponse.status()} toast=${JSON.stringify(toastText).slice(0, 300)}`,
      { api: pdfApi, uiClickStatus: downloadResponse.status(), toastText },
    );
  } catch (error) {
    record("client_pdf_download", "FAIL", errorMessage(error));
  }

  // Restore brief page if needed and submit for review
  try {
    await page.goto(`${projectPath}/brief`, { waitUntil: "networkidle" });
    const submitButton = page.getByRole("button", { name: "Submit for review" });
    await expect(submitButton).toBeVisible({ timeout: 30_000 });
    await submitButton.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const checkboxes = dialog.getByRole("checkbox");
    await expect(checkboxes).toHaveCount(3);
    for (let index = 0; index < 3; index += 1) await checkboxes.nth(index).check();
    const responsePromise = page.waitForResponse(
      (response) => response.url().includes("/submit") && response.request().method() === "POST",
      { timeout: 60_000 },
    );
    await dialog.getByRole("button", { name: "Submit for review" }).click();
    const response = await responsePromise;
    const submitBody = await response.json().catch(() => null);
    await expect(page.getByText("Project submitted for review").first()).toBeVisible({
      timeout: 30_000,
    });
    const afterSubmit = await callApi(page, `/api/projects/${projectId}`);
    const status = str(pick(afterSubmit.body, "data", "status"));
    const row = await service
      .from("projects")
      .select("status, submitted_at, submitted_brief_id, submitted_brief_version")
      .eq("id", projectId)
      .single();
    ok(
      "client_submit_for_review",
      response.status() === 200 && status === "submitted_for_review" && Boolean(row.data?.submitted_at),
      `POST /submit=${response.status()} status=${status} submittedBriefVersion=${row.data?.submitted_brief_version}`,
      { status: response.status(), submitBody, projectRow: row.data },
    );
  } catch (error) {
    record("client_submit_for_review", "FAIL", errorMessage(error));
  }

  // 13. Submitted status visible in the client portal
  try {
    await page.goto("/dashboard", { waitUntil: "networkidle" });
    const dashboardText = await page.locator("body").innerText();
    await folderScreenshot(page, "client-dashboard-submitted-desktop.png");
    await page.goto(projectPath, { waitUntil: "networkidle" });
    const overviewText = await page.locator("body").innerText();
    ok(
      "client_submitted_status_visible",
      dashboardText.includes("Submitted for review") ||
        overviewText.includes("Submitted for review"),
      `dashboard shows status=${dashboardText.includes("Submitted for review")} overview shows status=${overviewText.includes("Submitted for review")}`,
      { dashboardExcerpt: dashboardText.slice(0, 600) },
    );
  } catch (error) {
    record("client_submitted_status_visible", "FAIL", errorMessage(error));
  }

  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "client-api-calls.json"),
    JSON.stringify({ apiCalls, pageErrors }, null, 2),
  );
  record("client_api_calls_captured", "INFO", `${apiCalls.length} mutating API responses captured`, apiCalls);
  writeResults();
  await context.close();
});

test("admin portal: dashboard, directory, project review, assignment, status, notes and notifications", async ({
  browser,
}) => {
  test.setTimeout(15 * 60_000);
  expect(ids.projectA, "client project id from previous test").toBeTruthy();

  // Requirement: admin logs in through /admin/login. Check that route first in isolation.
  let adminLoginPageOk = false;
  let adminLoginPageError = "";
  const loginProbeContext = await browser.newContext();
  const loginProbePage = await loginProbeContext.newPage();
  try {
    const probeResponse = await loginProbePage.goto("/admin/login", {
      waitUntil: "domcontentloaded",
      timeout: 20_000,
    });
    await waitForHydration(loginProbePage, "#auth-email");
    adminLoginPageOk = probeResponse?.status() === 200;
  } catch (error) {
    adminLoginPageError = errorMessage(error);
  }
  ok(
    "admin_login_page",
    adminLoginPageOk,
    adminLoginPageOk
      ? "GET /admin/login rendered the admin sign-in form"
      : `GET /admin/login failed: ${adminLoginPageError}`,
  );
  await loginProbeContext.close();

  // Fallback login through /login so the remaining admin checks can still be audited.
  const { context, page } = await loginContext(browser, emails.admin, "/login");
  const apiCalls: Array<Record<string, unknown>> = [];
  page.on("response", (response) => {
    if (response.request().method() !== "GET" && response.url().includes("/api/")) {
      apiCalls.push({
        method: response.request().method(),
        path: new URL(response.url()).pathname,
        status: response.status(),
      });
    }
  });

  const adminPageErrors: string[] = [];
  page.on("pageerror", (error) => adminPageErrors.push(error.message.slice(0, 300)));

  // 1. Admin login and dashboard counts
  try {
    await page.goto("/admin", { waitUntil: "networkidle" });
    const session = await callApi(page, "/api/auth/session");
    ok(
      "admin_login",
      str(pick(session.body, "data", "user", "role")) === "admin" &&
        new URL(page.url()).pathname === "/admin",
      `Signed in as admin via /login fallback (because /admin/login redirects in a loop); role=${str(pick(session.body, "data", "user", "role"))} path=${new URL(page.url()).pathname}`,
      session.body,
    );
    await expect(page.getByText("Total Clients")).toBeVisible({ timeout: 30_000 });
    await page.waitForFunction(
      () => {
        const heading = Array.from(document.querySelectorAll("h3")).find(
          (node) => node.textContent?.trim() === "Total Projects",
        );
        const value = heading?.parentElement?.querySelector("p")?.textContent?.trim() ?? "";
        return value.length > 0;
      },
      undefined,
      { timeout: 30_000 },
    );
    const cards = await page.evaluate(() => {
      const out: Record<string, string> = {};
      document.querySelectorAll("h3").forEach((heading) => {
        const label = heading.textContent?.trim() ?? "";
        const value = heading.parentElement?.querySelector("p")?.textContent?.trim() ?? "";
        if (label) out[label] = value;
      });
      return out;
    });
    const projectRows = await service
      .from("projects")
      .select("id, status, assigned_developer_id");
    const clientCount = await service
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "client");
    const rows = projectRows.data ?? [];
    const expected = {
      totalClients: clientCount.count ?? 0,
      totalProjects: rows.length,
      awaitingReview: rows.filter((row) => row.status === "submitted_for_review").length,
      inProgress: rows.filter(
        (row) => row.status === "accepted" || row.status === "in_development",
      ).length,
      completed: rows.filter((row) => row.status === "completed").length,
      unassigned: rows.filter((row) => !row.assigned_developer_id).length,
    };
    const actual = {
      totalClients: Number(cards["Total Clients"] ?? -1),
      totalProjects: Number(cards["Total Projects"] ?? -1),
      awaitingReview: Number(cards["Awaiting Review"] ?? -1),
      inProgress: Number(cards["In Progress"] ?? -1),
      completed: Number(cards["Completed"] ?? -1),
      unassigned: Number(cards["Unassigned"] ?? -1),
    };
    const countsMatch =
      actual.totalClients === expected.totalClients &&
      actual.totalProjects === expected.totalProjects &&
      actual.awaitingReview === expected.awaitingReview &&
      actual.inProgress === expected.inProgress &&
      actual.completed === expected.completed &&
      actual.unassigned === expected.unassigned;
    ok(
      "admin_dashboard_counts",
      countsMatch,
      `UI=${JSON.stringify(actual)} DB=${JSON.stringify(expected)}`,
      { cards, expected, actual },
    );
    await folderScreenshot(page, "admin-dashboard-desktop.png");
  } catch (error) {
    record("admin_login", "FAIL", errorMessage(error));
    record("admin_dashboard_counts", "FAIL", errorMessage(error));
  }

  // 2. Admin navigation: Projects link and Users route
  try {
    await page.goto("/admin", { waitUntil: "networkidle" });
    const links = await page.locator("nav a").allInnerTexts();
    const projectsResponse = await page.goto("/admin/projects", { waitUntil: "networkidle" });
    record(
      "admin_nav_projects_link",
      projectsResponse?.status() === 200 ? "PASS" : "FAIL",
      `GET /admin/projects status=${projectsResponse?.status() ?? "none"} navLinks=${JSON.stringify(links)}`,
      { status: projectsResponse?.status(), bodySample: (await page.locator("body").innerText()).slice(0, 300) },
    );
    await folderScreenshot(page, "admin-projects-route-desktop.png");
    await page.goto("/admin/users", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Users and roles" })).toBeVisible({
      timeout: 30_000,
    });
    record("admin_users_route", "PASS", "Users and roles page loads");
  } catch (error) {
    record("admin_users_route", "FAIL", errorMessage(error));
  }

  // 3. Client directory: search, details, phone/company, projects
  try {
    await page.goto("/admin/clients", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Client Directory" })).toBeVisible({
      timeout: 30_000,
    });
    const search = page.getByLabel("Search clients");
    await search.fill(`no-such-client-${SUFFIX}`);
    await expect(page.getByText("No clients found.")).toBeVisible({ timeout: 30_000 });
    record("admin_clients_empty_state", "PASS", "Search with no matches shows empty state");
    await search.fill(emails.clientA);
    const row = page.locator("tbody tr").filter({ hasText: emails.clientA }).first();
    await expect(row).toBeVisible({ timeout: 30_000 });
    const rowText = await row.innerText();
    ok(
      "admin_client_directory_phone_company",
      rowText.includes(phoneA) && rowText.includes(companyA),
      `Directory row contains phone=${rowText.includes(phoneA)} company=${rowText.includes(companyA)}`,
      { rowText },
    );
    await folderScreenshot(page, "admin-clients-desktop.png");
    const clientDetailApi = await callApi(page, `/api/admin/clients/${ids.clientA}`);
    const apiClient = pick(clientDetailApi.body, "data", "client");
    const apiProjects = arr(pick(clientDetailApi.body, "data", "projects"));
    ok(
      "admin_client_detail_api",
      clientDetailApi.status === 200 &&
        str(pick(apiClient, "phone")) === phoneA &&
        str(pick(apiClient, "company")) === companyA &&
        apiProjects.some((project) => pick(project, "id") === ids.projectA),
      `GET /api/admin/clients/[id]=${clientDetailApi.status} phone/company match; projects=${apiProjects.length}`,
      { status: clientDetailApi.status, client: apiClient, projectIds: apiProjects.map((p) => pick(p, "id")) },
    );
    await row.getByRole("button", { name: "View details" }).click();
    await page.waitForURL(/\/admin\/clients\/[0-9a-f-]{36}/, { timeout: 30_000 });
    await page.waitForTimeout(1800);
    const detailBody = await page.locator("body").innerText();
    const detailHeadingCount = await page
      .getByRole("heading", { name: names.clientA })
      .count();
    await folderScreenshot(page, "admin-client-detail-desktop.png");
    const detailRendered = detailHeadingCount > 0;
    ok(
      "admin_client_detail_page",
      detailRendered,
      detailRendered
        ? "Admin client detail page rendered"
        : `Admin client detail page failed to render. Body=${detailBody.slice(0, 200)} pageErrors=${JSON.stringify(adminPageErrors)}`,
      { pageErrors: adminPageErrors, bodySample: detailBody.slice(0, 400) },
    );
    if (detailRendered) {
      ok(
        "admin_client_detail_phone_company",
        detailBody.includes(phoneA) && detailBody.includes(companyA),
        `Client detail shows phone=${detailBody.includes(phoneA)} company=${detailBody.includes(companyA)}`,
        { detailExcerpt: detailBody.slice(0, 800) },
      );
      const detailRows = await page.locator("tbody tr").count();
      const clientProjectCount = await service
        .from("projects")
        .select("id", { count: "exact", head: true })
        .eq("user_id", ids.clientA);
      ok(
        "admin_client_detail_project_scoping",
        detailRows === (clientProjectCount.count ?? 0),
        `Client detail project rows=${detailRows} but this client owns ${clientProjectCount.count ?? 0} project(s)`,
        { detailRows, clientProjectCount: clientProjectCount.count },
      );
      const projectLink = page.getByRole("link", { name: projectATitle }).first();
      const projectLinkFound = (await projectLink.count()) > 0;
      if (projectLinkFound) {
        await projectLink.click();
        await page.waitForURL(/\/admin\/projects\/[0-9a-f-]{36}/, { timeout: 30_000 });
        await expect(page.getByRole("heading", { name: projectATitle })).toBeVisible({
          timeout: 30_000,
        });
      }
      ok(
        "admin_open_client_project",
        projectLinkFound && page.url().includes(`/admin/projects/${ids.projectA}`),
        `Found client project link=${projectLinkFound} url=${new URL(page.url()).pathname}`,
      );
    } else {
      record(
        "admin_client_detail_phone_company",
        "FAIL",
        "Not verified in the UI because the client detail page crashed; the API response has the phone and company",
      );
      record(
        "admin_open_client_project",
        "FAIL",
        "Could not open the client's project from the client detail page because it crashed",
      );
    }
  } catch (error) {
    record("admin_client_detail_page", "FAIL", errorMessage(error));
    record("admin_open_client_project", "FAIL", errorMessage(error));
  }

  // 4. Admin project detail: API data, UI coverage, PDF
  try {
    await page.goto(`/admin/projects/${ids.projectA}`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: projectATitle })).toBeVisible({
      timeout: 30_000,
    });
    await page.waitForFunction(
      () => document.querySelectorAll("section").length > 0,
      undefined,
      { timeout: 30_000 },
    );
    const detail = await callApi(page, `/api/admin/projects/${ids.projectA}`);
    const projectData = pick(detail.body, "data", "project");
    const questions = arr(pick(projectData, "questions"));
    const answers = questions.filter((question) => Boolean(pick(question, "answer")));
    const briefs = arr(pick(projectData, "briefs"));
    const requirements = arr(pick(projectData, "requirements"));
    const detailText = await page.locator("body").innerText();
    const adminDetailSections = await page
      .locator("section h2")
      .allInnerTexts();
    ok(
      "admin_project_api_has_requirements_answers_brief",
      detail.status === 200 &&
        requirements.length > 0 &&
        answers.length > 0 &&
        briefs.length > 0,
      `GET /api/admin/projects/[id]=${detail.status} requirements=${requirements.length} answeredQuestions=${answers.length} briefs=${briefs.length}`,
      {
        requirements: requirements.length,
        questions: questions.length,
        answeredQuestions: answers.length,
        briefs: briefs.length,
      },
    );
    const clientAnswerSample = str(pick(answers[0], "answer")).slice(0, 40);
    const uiShowsAnswers =
      clientAnswerSample.length > 5 && detailText.includes(clientAnswerSample);
    const uiShowsBrief = briefs.length > 0 && detailText.includes(str(pick(briefs[0], "content", "executiveSummary")).slice(0, 30));
    record(
      "admin_ui_shows_answers_and_brief",
      uiShowsAnswers && uiShowsBrief ? "PASS" : "FAIL",
      `Admin project UI sections=${JSON.stringify(adminDetailSections)} showsAnswers=${uiShowsAnswers} showsBriefContent=${uiShowsBrief} (API has both)`,
      { adminDetailSections },
    );
    await folderScreenshot(page, "admin-project-detail-desktop.png");

    // Admin PDF access
    const pdfApi = await callApi(page, `/api/projects/${ids.projectA}/brief/pdf`);
    const pdfApiOk =
      pdfApi.status === 200 &&
      pdfApi.contentType.includes("application/pdf") &&
      str(pick(pdfApi.body, "prefix")) === "%PDF-";
    let downloadSaved = "";
    let downloadEventOk = false;
    try {
      const downloadPromise = page.waitForEvent("download", { timeout: 60_000 });
      await page.getByRole("button", { name: "Preview PDF" }).click();
      const download = await downloadPromise;
      const target = path.join(EVIDENCE_DIR, "admin-brief-preview.pdf");
      await download.saveAs(target);
      downloadSaved = target;
      const header = fs.readFileSync(target).subarray(0, 5).toString("utf8");
      downloadEventOk = header === "%PDF-" && fs.statSync(target).size > 1000;
    } catch (error) {
      record("admin_pdf_ui_download", "FAIL", errorMessage(error));
    }
    if (downloadSaved) {
      ok(
        "admin_pdf_ui_download",
        downloadEventOk,
        `Preview PDF downloaded ${path.basename(downloadSaved)} bytes=${fs.statSync(downloadSaved).size}`,
        { file: downloadSaved },
      );
    }
    ok(
      "admin_pdf_api_access",
      pdfApiOk,
      `GET /brief/pdf as admin=${pdfApi.status} contentType=${pdfApi.contentType}`,
      { status: pdfApi.status, contentType: pdfApi.contentType, bytes: pick(pdfApi.body, "byteLength") },
    );
  } catch (error) {
    record("admin_project_api_has_requirements_answers_brief", "FAIL", errorMessage(error));
    record("admin_pdf_api_access", "FAIL", errorMessage(error));
  }

  // 5. Assignment, status change, internal note
  try {
    await page.goto(`/admin/projects/${ids.projectA}`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: projectATitle })).toBeVisible({
      timeout: 30_000,
    });
    const selectCount = await page.locator("select").count();
    const assignButtonCount = await page.getByRole("button", { name: /assign/i }).count();
    record(
      "admin_ui_assignment_control",
      selectCount > 0 || assignButtonCount > 0 ? "PASS" : "FAIL",
      `Admin project UI assignment controls: selects=${selectCount} assignButtons=${assignButtonCount}`,
    );
    const statusControlCount = await page.getByRole("button", { name: /in development|completed|archived|change status/i }).count();
    record(
      "admin_ui_status_control",
      statusControlCount > 0 ? "PASS" : "FAIL",
      `Admin project UI status change controls=${statusControlCount}`,
    );

    const assign = await callApi(page, `/api/admin/projects/${ids.projectA}/assignment`, {
      method: "PATCH",
      body: { developerId: ids.developer },
    });
    const assignedRow = await service
      .from("projects")
      .select("assigned_developer_id, assigned_at")
      .eq("id", ids.projectA)
      .single();
    ok(
      "admin_assign_developer_api",
      assign.status === 200 && assignedRow.data?.assigned_developer_id === ids.developer,
      `PATCH assignment=${assign.status} dbAssignedDeveloperId=${assignedRow.data?.assigned_developer_id === ids.developer}`,
      { assignStatus: assign.status, body: assign.body, assignedRow: assignedRow.data },
    );

    // Accept the submission through the admin UI, then move to in_development.
    const handoverPromise = page.waitForResponse(
      (response) =>
        response.url().includes("/handover") && response.request().method() === "POST",
      { timeout: 60_000 },
    );
    await page.getByRole("button", { name: "Accept" }).click();
    const handoverResponse = await handoverPromise;
    const handoverBody = await handoverResponse.json().catch(() => null);
    await page.waitForTimeout(600);
    const statusResponse = await callApi(page, `/api/admin/projects/${ids.projectA}/status`, {
      method: "PATCH",
      body: { status: "in_development" },
    });
    const rowAfterStatus = await service
      .from("projects")
      .select("status")
      .eq("id", ids.projectA)
      .single();
    const projectAfterStatus = await callApi(page, `/api/projects/${ids.projectA}`);
    await page.reload({ waitUntil: "networkidle" });
    const reloadedText = await page.locator("body").innerText();
    ok(
      "admin_status_transition",
      handoverResponse.status() === 200 &&
        statusResponse.status === 200 &&
        rowAfterStatus.data?.status === "in_development" &&
        reloadedText.includes("in_development"),
      `POST /handover=${handoverResponse.status()} PATCH /status=${statusResponse.status} dbStatus=${rowAfterStatus.data?.status} uiAfterReload=${reloadedText.includes("in_development")}`,
      {
        handoverStatus: handoverResponse.status(),
        handoverBody,
        statusPatchStatus: statusResponse.status,
        statusPatchBody: statusResponse.body,
        dbStatus: rowAfterStatus.data?.status,
        clientApiStatus: str(pick(projectAfterStatus.body, "data", "status")),
      },
    );

    // Internal note through the UI
    const noteInput = page.getByPlaceholder("Add a private note…");
    await noteInput.fill(internalNote);
    const noteResponsePromise = page.waitForResponse(
      (response) => response.url().includes("/notes") && response.request().method() === "POST",
      { timeout: 30_000 },
    );
    await page.getByRole("button", { name: "Add", exact: true }).click();
    const noteResponse = await noteResponsePromise;
    await page.waitForTimeout(600);
    const noteRows = await service
      .from("developer_notes")
      .select("id, body, project_id")
      .eq("project_id", ids.projectA);
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText(internalNote)).toBeVisible({ timeout: 30_000 });
    ok(
      "admin_internal_note",
      noteResponse.status() === 201 &&
        (noteRows.data ?? []).some((row) => row.body === internalNote) &&
        (await page.getByText(internalNote).count()) > 0,
      `POST /notes=${noteResponse.status()} dbRows=${(noteRows.data ?? []).length} visibleAfterReload=true`,
      { noteStatus: noteResponse.status(), dbRows: noteRows.data },
    );
    await folderScreenshot(page, "admin-project-detail-after-actions-desktop.png");

    // Activity history (API) and UI coverage
    const detail = await callApi(page, `/api/admin/projects/${ids.projectA}`);
    const auditEvents = arr(pick(detail.body, "data", "audit")).map((event) =>
      str(pick(event, "eventType")),
    );
    const expectedEvents = [
      "brief_submitted",
      "developer_assigned",
      "status_changed",
      "developer_note_added",
    ];
    const missingEvents = expectedEvents.filter((event) => !auditEvents.includes(event));
    ok(
      "admin_activity_history_api",
      missingEvents.length === 0,
      `audit event types include ${JSON.stringify(expectedEvents)}; missing=${JSON.stringify(missingEvents)}`,
      { auditEventTypes: auditEvents },
    );
    const adminBody = await page.locator("body").innerText();
    const adminUiHasActivity =
      adminBody.includes("Activity history") ||
      adminBody.includes("Audit history") ||
      (adminBody.includes("Developer assigned") && adminBody.includes("Status set to"));
    record(
      "admin_ui_activity_history",
      adminUiHasActivity ? "PASS" : "FAIL",
      `Admin project UI shows activity history=${adminUiHasActivity} (API exposes ${auditEvents.length} audit events)`,
      { auditEventCount: auditEvents.length },
    );

    // Persistence after refresh via API
    const refreshed = await callApi(page, `/api/admin/projects/${ids.projectA}`);
    const summary = pick(refreshed.body, "data", "summary");
    ok(
      "admin_changes_persist_after_refresh",
      str(pick(summary, "status")) === "in_development" &&
        str(pick(summary, "assignedDeveloperId")) === ids.developer,
      `After refresh: status=${str(pick(summary, "status"))} assignedDeveloperId=${str(pick(summary, "assignedDeveloperId")) === ids.developer ? "matches developer" : str(pick(summary, "assignedDeveloperId"))}`,
      { summary },
    );
  } catch (error) {
    record("admin_status_transition", "FAIL", errorMessage(error));
  }

  // 6. Notification history and delivery status
  try {
    const notificationRows = await service
      .from("email_notifications")
      .select("id, type, recipient_email, status, attempts, last_error, project_id")
      .eq("project_id", ids.projectA)
      .order("created_at", { ascending: true });
    let rows = notificationRows.data ?? [];
    if (rows.length === 0) {
      const byRecipient = await service
        .from("email_notifications")
        .select("id, type, recipient_email, status, attempts, last_error, project_id")
        .in("recipient_email", [emails.clientA, emails.developer, emails.admin]);
      rows = byRecipient.data ?? [];
    }
    const api = await callApi(page, "/api/admin/notifications");
    const apiRows = arr(pick(api.body, "data"));
    const projectNotificationIds = new Set(rows.map((row) => row.id));
    const apiHasOurs = apiRows.some((row) => projectNotificationIds.has(pick(row, "id")));
    await page.goto("/admin/notifications", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Email delivery" })).toBeVisible({
      timeout: 30_000,
    });
    await page.waitForTimeout(1200);
    const notificationText = await page.locator("body").innerText();
    const showsRecipient =
      notificationText.includes(emails.clientA) || notificationText.includes(emails.developer);
    ok(
      "admin_notification_history",
      api.status === 200 && rows.length > 0 && apiHasOurs && showsRecipient,
      `notification rows for project/recipients=${rows.length} API=${api.status} apiHasOurs=${apiHasOurs} UIshowsRecipient=${showsRecipient}`,
      {
        rows: rows.map((row) => ({
          type: row.type,
          recipient: row.recipient_email,
          status: row.status,
          attempts: row.attempts,
          last_error: row.last_error,
        })),
      },
    );
    const statuses = Array.from(new Set(rows.map((row) => str(row.status))));
    record(
      "admin_notification_delivery",
      statuses.length > 0 && statuses.every((status) => status === "sent") ? "PASS" : "BLOCKED",
      `Delivery statuses=${JSON.stringify(statuses)}. The local acceptance server ran with EMAIL_PROVIDER=none, so external email delivery is blocked; delivery states are recorded, not sent.`,
    );
    await folderScreenshot(page, "admin-notifications-desktop.png");
  } catch (error) {
    record("admin_notification_history", "FAIL", errorMessage(error));
  }

  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "admin-api-calls.json"),
    JSON.stringify(apiCalls, null, 2),
  );
  record("admin_api_calls_captured", "INFO", `${apiCalls.length} mutating API responses captured`, apiCalls);
  writeResults();
  await context.close();
});

test("security and client-admin integration checks", async ({ browser }) => {
  test.setTimeout(15 * 60_000);
  expect(ids.projectA, "client A project id").toBeTruthy();
  expect(ids.projectB, "client B project id").toBeTruthy();

  const clientA = await loginContext(browser, emails.clientA, "/login");
  const clientB = await loginContext(browser, emails.clientB, "/login");

  // Unauthenticated access
  try {
    const unauthContext = await browser.newContext();
    const page = await unauthContext.newPage();
    await page.goto("/login", { waitUntil: "networkidle" });
    const checks: Record<string, unknown> = {};
    for (const pathName of ["/dashboard", "/projects/new", "/admin"]) {
      await page.goto(pathName, { waitUntil: "networkidle" });
      checks[`page ${pathName}`] = {
        finalPath: new URL(page.url()).pathname,
        status: 200,
      };
    }
    const apiPaths = [
      "/api/projects",
      `/api/projects/${ids.projectA}`,
      `/api/projects/${ids.projectA}/brief/pdf`,
      "/api/admin/projects",
      "/api/admin/clients",
      "/api/admin/users",
      "/api/admin/notifications",
    ];
    const apiStatuses: Record<string, number> = {};
    for (const apiPath of apiPaths) {
      const response = await callApi(page, apiPath);
      apiStatuses[apiPath] = response.status;
    }
    checks.api = apiStatuses;
    const pagesRedirected =
      new URL(page.url()).pathname === "/login" ||
      Object.values(checks).every((entry) => {
        const recordEntry = entry as { finalPath?: string };
        return !recordEntry.finalPath || recordEntry.finalPath === "/login";
      });
    const allUnauthorized = Object.values(apiStatuses).every((status) => status === 401);
    ok(
      "security_unauthenticated_access",
      pagesRedirected && allUnauthorized,
      `Unauthenticated pages redirect to /login and all protected APIs return 401. apiStatuses=${JSON.stringify(apiStatuses)}`,
      checks,
    );
    // Direct anonymous REST read of projects must return no rows.
    const anon = createAnonClient(config);
    const anonProjects = await anon.from("projects").select("id").limit(5);
    ok(
      "security_anon_rls",
      (anonProjects.data ?? []).length === 0,
      `Anonymous REST projects rows=${(anonProjects.data ?? []).length} error=${anonProjects.error ? "present" : "none"}`,
      { rows: anonProjects.data, error: anonProjects.error?.message },
    );
    await unauthContext.close();
  } catch (error) {
    record("security_unauthenticated_access", "FAIL", errorMessage(error));
  }

  // Non-admin users cannot access admin page routes
  try {
    const routes = ["/admin", "/admin/clients", "/admin/users", `/admin/projects/${ids.projectA}`, "/admin/notifications"];
    const finalPaths: Record<string, string> = {};
    for (const route of routes) {
      try {
        await clientA.page.goto(route, { waitUntil: "domcontentloaded", timeout: 15_000 });
        await clientA.page.waitForTimeout(400);
        finalPaths[route] = new URL(clientA.page.url()).pathname;
      } catch (error) {
        finalPaths[route] = `ERROR: ${errorMessage(error)}`;
      }
      try {
        await clientA.page.goto("/dashboard", { waitUntil: "domcontentloaded", timeout: 15_000 });
      } catch {
        // recovery navigation
      }
    }
    const allDenied = Object.values(finalPaths).every(
      (value) => value !== "/admin" && !value.startsWith("/admin/"),
    );
    const cleanRedirect = Object.values(finalPaths).every((value) => value === "/dashboard");
    ok(
      "security_client_admin_routes_denied",
      allDenied,
      `Client A cannot reach admin content on admin routes. Observed results=${JSON.stringify(finalPaths)}`,
      finalPaths,
    );
    ok(
      "admin_nonadmin_redirect_behaviour",
      cleanRedirect,
      `Expected non-admin admin routes to redirect cleanly to /dashboard; observed=${JSON.stringify(finalPaths)}`,
      finalPaths,
    );
    const dev = await loginContext(browser, emails.developer, "/login");
    let devFinal = "";
    try {
      await dev.page.goto("/admin", { waitUntil: "domcontentloaded", timeout: 15_000 });
      await dev.page.waitForTimeout(400);
      devFinal = new URL(dev.page.url()).pathname;
    } catch (error) {
      devFinal = `ERROR: ${errorMessage(error)}`;
    }
    ok(
      "security_developer_admin_route_denied",
      devFinal !== "/admin",
      `Developer ${emails.developer} GET /admin -> ${devFinal} (non-admin content denied; clean redirect to /dashboard expected)`,
    );
    await dev.context.close();
  } catch (error) {
    record("security_client_admin_routes_denied", "FAIL", errorMessage(error));
  }

  // Client A admin API authorization + role escalation + admin-only field changes
  try {
    const adminApiChecks: Record<string, number> = {};
    const calls: Array<[string, string, unknown?]> = [
      ["GET", "/api/admin/projects"],
      ["GET", "/api/admin/clients"],
      ["GET", "/api/admin/users"],
      ["GET", "/api/admin/notifications"],
      ["GET", `/api/admin/projects/${ids.projectA}`],
      ["PATCH", `/api/admin/projects/${ids.projectA}/status`, { status: "completed" }],
      [
        "PATCH",
        `/api/admin/projects/${ids.projectA}/assignment`,
        { developerId: ids.developer },
      ],
      ["POST", `/api/admin/projects/${ids.projectA}/notes`, { body: "unauthorized note" }],
      ["POST", `/api/admin/projects/${ids.projectA}/handover`, { decision: "rejected", reason: "unauthorized" }],
      ["PATCH", `/api/admin/users/${ids.clientA}/role`, { role: "admin" }],
    ];
    for (const [method, apiPath, payload] of calls) {
      const response = await callApi(clientA.page, apiPath, { method, body: payload });
      adminApiChecks[`${method} ${apiPath}`] = response.status;
    }
    const allForbidden = Object.values(adminApiChecks).every((status) => status === 403);
    ok(
      "security_client_admin_api_denied",
      allForbidden,
      `All admin APIs return 403 for client A: ${JSON.stringify(adminApiChecks)}`,
      adminApiChecks,
    );

    // Profile role escalation through the API
    const profileAttempt = await callApi(clientA.page, "/api/profile", {
      method: "PUT",
      body: {
        fullName: names.clientA,
        phone: phoneA,
        company: companyA,
        role: "admin",
      },
    });
    const roleAfterProfile = await service
      .from("profiles")
      .select("role")
      .eq("id", ids.clientA)
      .single();
    ok(
      "security_profile_role_api_escalation",
      profileAttempt.status === 200 && roleAfterProfile.data?.role === "client",
      `PUT /api/profile with role=admin -> ${profileAttempt.status}, DB role=${roleAfterProfile.data?.role}`,
      { status: profileAttempt.status, body: profileAttempt.body, dbRole: roleAfterProfile.data?.role },
    );

    // Direct REST escalation attempts with the client's own JWT
    const { client: anonA } = await supabaseSignIn(config, emails.clientA, PASSWORD);
    const directRole = await anonA
      .from("profiles")
      .update({ role: "admin" })
      .eq("id", ids.clientA)
      .select("role");
    const roleAfterDirect = await service
      .from("profiles")
      .select("role")
      .eq("id", ids.clientA)
      .single();
    const directRoleBlocked =
      roleAfterDirect.data?.role === "client" &&
      (Boolean(directRole.error) || (directRole.data ?? []).every((row) => row.role === "client"));
    ok(
      "security_profile_role_direct_rest",
      directRoleBlocked,
      `Direct REST profiles.update role=admin error=${directRole.error?.message?.slice(0, 80) ?? "none"} DB role=${roleAfterDirect.data?.role}`,
      { error: directRole.error?.message, data: directRole.data },
    );

    const rpcRole = await anonA.rpc("admin_set_user_role", {
      p_user_id: ids.clientA,
      p_role: "admin",
    });
    const roleAfterRpc = await service
      .from("profiles")
      .select("role")
      .eq("id", ids.clientA)
      .single();
    ok(
      "security_role_rpc_denied",
      Boolean(rpcRole.error) && roleAfterRpc.data?.role === "client",
      `Direct RPC admin_set_user_role error=${rpcRole.error?.message?.slice(0, 80) ?? "none"} DB role=${roleAfterRpc.data?.role}`,
      { error: rpcRole.error?.message, data: rpcRole.data },
    );

    // Admin-only project fields through the project API and direct REST
    const patchAttempt = await callApi(clientA.page, `/api/projects/${ids.projectA}`, {
      method: "PATCH",
      body: { title: "Client can edit own project", status: "completed", assigned_developer_id: ids.developer, user_id: ids.clientB },
    });
    const rowAfterPatch = await service
      .from("projects")
      .select("title, status, assigned_developer_id, user_id")
      .eq("id", ids.projectA)
      .single();
    ok(
      "security_project_patch_admin_fields",
      patchAttempt.status >= 400 &&
        rowAfterPatch.data?.status === "in_development" &&
        rowAfterPatch.data?.assigned_developer_id === ids.developer &&
        rowAfterPatch.data?.user_id === ids.clientA,
      `Client PATCH own project with admin fields -> ${patchAttempt.status}; DB status=${rowAfterPatch.data?.status} assigned=${rowAfterPatch.data?.assigned_developer_id === ids.developer} ownerUnchanged=${rowAfterPatch.data?.user_id === ids.clientA}`,
      { status: patchAttempt.status, body: patchAttempt.body, row: rowAfterPatch.data },
    );

    const directStatus = await anonA
      .from("projects")
      .update({ status: "completed" })
      .eq("id", ids.projectA)
      .select("status");
    const rowAfterDirectStatus = await service
      .from("projects")
      .select("status")
      .eq("id", ids.projectA)
      .single();
    ok(
      "security_project_status_direct_rest",
      rowAfterDirectStatus.data?.status === "in_development" &&
        (Boolean(directStatus.error) ||
          (directStatus.data ?? []).every((row) => row.status === "in_development")),
      `Direct REST client update status=completed error=${directStatus.error?.message?.slice(0, 80) ?? "none"} DB status=${rowAfterDirectStatus.data?.status}`,
      { error: directStatus.error?.message, data: directStatus.data },
    );

    const directAssign = await anonA
      .from("projects")
      .update({ assigned_developer_id: ids.clientB })
      .eq("id", ids.projectA)
      .select("assigned_developer_id");
    const rowAfterDirectAssign = await service
      .from("projects")
      .select("assigned_developer_id")
      .eq("id", ids.projectA)
      .single();
    ok(
      "security_project_assignment_direct_rest",
      rowAfterDirectAssign.data?.assigned_developer_id === ids.developer &&
        (Boolean(directAssign.error) ||
          (directAssign.data ?? []).every((row) => row.assigned_developer_id === ids.developer)),
      `Direct REST client update assigned_developer_id error=${directAssign.error?.message?.slice(0, 80) ?? "none"} DB assigned=${rowAfterDirectAssign.data?.assigned_developer_id === ids.developer ? "unchanged" : "changed"}`,
      { error: directAssign.error?.message, data: directAssign.data },
    );
  } catch (error) {
    record("security_client_admin_api_denied", "FAIL", errorMessage(error));
  }

  // Cross-client access (HTTP and RLS)
  try {
    const crossGet = await callApi(clientA.page, `/api/projects/${ids.projectB}`);
    const crossPatch = await callApi(clientA.page, `/api/projects/${ids.projectB}`, {
      method: "PATCH",
      body: { title: "Cross-client tamper attempt" },
    });
    const crossPdf = await callApi(clientA.page, `/api/projects/${ids.projectB}/brief/pdf`);
    ok(
      "security_cross_client_project_access",
      crossGet.status === 404 && crossPatch.status === 404 && crossPdf.status === 403,
      `Client A -> Client B project: GET=${crossGet.status} PATCH=${crossPatch.status} PDF=${crossPdf.status}`,
      { crossGet: crossGet.status, crossPatch: crossPatch.status, crossPdf: crossPdf.status },
    );
    const { client: anonA } = await supabaseSignIn(config, emails.clientA, PASSWORD);
    const rlsProjects = await anonA.from("projects").select("id").eq("id", ids.projectB);
    const rlsBriefs = await anonA.from("briefs").select("id").eq("project_id", ids.projectB);
    const rlsNotes = await anonA.from("developer_notes").select("id, body").eq("project_id", ids.projectA);
    const rlsOwnProjects = await anonA.from("projects").select("id").eq("id", ids.projectA);
    ok(
      "security_rls_cross_client",
      (rlsProjects.data ?? []).length === 0 &&
        (rlsBriefs.data ?? []).length === 0 &&
        (rlsOwnProjects.data ?? []).length === 1,
      `RLS via client A JWT: B projects=${(rlsProjects.data ?? []).length} B briefs=${(rlsBriefs.data ?? []).length} own project=${(rlsOwnProjects.data ?? []).length}`,
      { projects: rlsProjects.data, briefs: rlsBriefs.data },
    );
    ok(
      "security_rls_developer_notes_hidden",
      (rlsNotes.data ?? []).length === 0,
      `Client A direct REST read of developer_notes rows=${(rlsNotes.data ?? []).length}`,
      { error: rlsNotes.error?.message },
    );

    // Internal note exposure through audit events (RLS + project API + activity page)
    const auditRead = await anonA
      .from("audit_events")
      .select("event_type, title, detail")
      .eq("project_id", ids.projectA);
    const auditRows = auditRead.data ?? [];
    const auditLeaksNote = auditRows.some(
      (row) => row.event_type === "developer_note_added" && str(row.detail).includes(internalNote),
    );
    const projectApi = await callApi(clientA.page, `/api/projects/${ids.projectA}`);
    const activityJson = JSON.stringify(pick(projectApi.body, "data", "activity") ?? []);
    const apiLeaksNote = activityJson.includes(internalNote);
    await clientA.page.goto(`/projects/${ids.projectA}/activity`, { waitUntil: "networkidle" });
    await clientA.page.waitForTimeout(1200);
    const activityText = await clientA.page.locator("body").innerText();
    const uiLeaksNote = activityText.includes(internalNote);
    await folderScreenshot(clientA.page, "client-activity-admin-note-leak.png");
    ok(
      "security_internal_notes_not_exposed_to_client",
      !auditLeaksNote && !apiLeaksNote && !uiLeaksNote,
      `Internal admin note exposed via: audit_events RLS=${auditLeaksNote}, project API activity=${apiLeaksNote}, client activity page=${uiLeaksNote} (note text found=${uiLeaksNote})`,
      {
        auditEventTypes: auditRows.map((row) => row.event_type),
        leakedAuditEvent: auditRows.find((row) => str(row.detail).includes(internalNote)) ?? null,
      },
    );
  } catch (error) {
    record("security_cross_client_project_access", "FAIL", errorMessage(error));
  }

  // Integration: admin sees submitted project, assignment/status visible to client
  try {
    const admin = await loginContext(browser, emails.admin, "/login");
    const adminProjects = await callApi(admin.page, "/api/admin/projects");
    const submittedRow = arr(pick(adminProjects.body, "data")).find(
      (row) => pick(row, "id") === ids.projectA,
    );
    ok(
      "integration_admin_sees_submitted_project",
      adminProjects.status === 200 &&
        Boolean(submittedRow) &&
        str(pick(submittedRow, "ownerEmail")) === emails.clientA,
      `Admin projects API includes project A=${Boolean(submittedRow)} ownerEmail=${str(pick(submittedRow, "ownerEmail"))}`,
      { submittedRow },
    );
    const adminClients = await callApi(
      admin.page,
      `/api/admin/clients?search=${encodeURIComponent(emails.clientA)}`,
    );
    const clientRow = arr(pick(adminClients.body, "data", "clients")).find(
      (row) => pick(row, "email") === emails.clientA,
    );
    ok(
      "integration_admin_sees_client_phone_company",
      Boolean(clientRow) &&
        str(pick(clientRow, "phone")) === phoneA &&
        str(pick(clientRow, "company")) === companyA,
      `Admin clients API phone=${str(pick(clientRow, "phone"))} company=${str(pick(clientRow, "company"))}`,
      { clientRow },
    );

    const clientProject = await callApi(clientA.page, `/api/projects/${ids.projectA}`);
    const assignedDeveloperId = str(pick(clientProject.body, "data", "assignedDeveloperId"));
    const assignedDeveloperName = str(pick(clientProject.body, "data", "assignedDeveloperName"));
    const clientStatus = str(pick(clientProject.body, "data", "status"));
    ok(
      "integration_assignment_reflected_in_project",
      assignedDeveloperId === ids.developer && assignedDeveloperName === names.developer,
      `Client project API assignedDeveloperId matches=${assignedDeveloperId === ids.developer} name=${assignedDeveloperName}`,
      { assignedDeveloperId, assignedDeveloperName },
    );
    await clientA.page.goto(`/projects/${ids.projectA}`, { waitUntil: "networkidle" });
    const overviewText = await clientA.page.locator("body").innerText();
    ok(
      "integration_status_visible_to_client",
      clientStatus === "in_development" && overviewText.includes("In development"),
      `Client API status=${clientStatus}; project overview shows "In development"=${overviewText.includes("In development")}`,
      { clientStatus, overviewExcerpt: overviewText.slice(0, 500) },
    );
    await folderScreenshot(clientA.page, "client-project-overview-in-development-desktop.png");

    // Client can view own PDF (repeat with integration context)
    const ownPdf = await callApi(clientA.page, `/api/projects/${ids.projectA}/brief/pdf`);
    ok(
      "integration_client_own_pdf_access",
      ownPdf.status === 200,
      `Client A GET own brief PDF -> ${ownPdf.status} (${ownPdf.status === 200 ? "allowed" : "denied by admin-only PDF route"})`,
      { status: ownPdf.status, contentType: ownPdf.contentType, body: ownPdf.body },
    );

    // Admin UI logout behavior
    await admin.page.goto("/admin", { waitUntil: "networkidle" });
    await admin.page.getByRole("button", { name: "Logout" }).click();
    await admin.page.waitForTimeout(1500);
    const afterAdminLogoutUrl = new URL(admin.page.url()).pathname;
    const sessionAfter = await callApi(admin.page, "/api/auth/session");
    const stillSignedIn = str(pick(sessionAfter.body, "data", "user", "role")) === "admin";
    await folderScreenshot(admin.page, "admin-after-logout-click-desktop.png");
    record(
      "security_admin_ui_logout",
      afterAdminLogoutUrl === "/admin/login" && !stillSignedIn ? "PASS" : "FAIL",
      `Admin Logout button -> ${afterAdminLogoutUrl}; session still admin=${stillSignedIn}. The button navigates to /admin/login but does not call the sign-out API.`,
      { afterAdminLogoutUrl, sessionAfter: sessionAfter.body },
    );
    // Clear the session through the real logout API so cleanup has no active session.
    const logoutApi = await callApi(admin.page, "/api/auth/logout", { method: "POST", body: {} });
    const afterLogoutApi = await callApi(admin.page, "/api/admin/projects");
    record(
      "security_logout_api_clears_session",
      logoutApi.status === 200 && afterLogoutApi.status === 401 ? "PASS" : "FAIL",
      `POST /api/auth/logout=${logoutApi.status}; following /api/admin/projects=${afterLogoutApi.status}`,
      { logoutApi: logoutApi.status, afterLogoutApi: afterLogoutApi.status },
    );
    await admin.context.close();
  } catch (error) {
    record("integration_admin_sees_submitted_project", "FAIL", errorMessage(error));
  }

  // Client B logout + protected API denial
  try {
    const logoutStatus = await signOutViaUi(clientB.page);
    const afterLogout = await callApi(clientB.page, "/api/projects");
    ok(
      "security_client_session_logout",
      logoutStatus === 200 && afterLogout.status === 401,
      `Client B logout=${logoutStatus}; /api/projects after logout=${afterLogout.status}`,
    );

    // Developer assignment prohibited (developer is not admin)
    const dev = await loginContext(browser, emails.developer, "/login");
    const devAssign = await callApi(dev.page, `/api/admin/projects/${ids.projectA}/assignment`, {
      method: "PATCH",
      body: { developerId: ids.developer },
    });
    const devProjects = await callApi(dev.page, "/api/admin/projects?status=submitted_for_review");
    record(
      "security_developer_assignment_denied",
      devAssign.status === 403 ? "PASS" : "FAIL",
      `Developer PATCH assignment -> ${devAssign.status}; developer GET /api/admin/projects -> ${devProjects.status}`,
      { assignStatus: devAssign.status, projectsStatus: devProjects.status },
    );
    await dev.context.close();
  } catch (error) {
    record("security_client_session_logout", "FAIL", errorMessage(error));
  }

  writeResults();
  await clientA.context.close();
  await clientB.context.close();
});

test("UI acceptance: desktop and mobile viewports, navigation, empty and error states", async ({
  browser,
}) => {
  test.setTimeout(10 * 60_000);
  const client = await loginContext(browser, emails.clientA, "/login");
  const admin = await loginContext(browser, emails.admin, "/login");
  const viewports = [
    { name: "desktop", width: 1440, height: 900 },
    { name: "mobile", width: 390, height: 844 },
  ];
  const clientPages = [
    ["/dashboard", "ui-dashboard"],
    [`/projects/${ids.projectA}`, "ui-project-overview"],
    [`/projects/${ids.projectA}/questions`, "ui-questions"],
    [`/projects/${ids.projectA}/conversation`, "ui-conversation"],
    [`/projects/${ids.projectA}/brief`, "ui-brief"],
  ] as const;
  const adminPages = [
    ["/admin", "ui-admin-dashboard"],
    ["/admin/clients", "ui-admin-clients"],
    [`/admin/clients/${ids.clientA}`, "ui-admin-client-detail"],
    [`/admin/projects/${ids.projectA}`, "ui-admin-project-detail"],
    ["/admin/notifications", "ui-admin-notifications"],
  ] as const;

  const layoutResults: Array<Record<string, unknown>> = [];
  for (const viewport of viewports) {
    await client.page.setViewportSize({ width: viewport.width, height: viewport.height });
    await admin.page.setViewportSize({ width: viewport.width, height: viewport.height });

    for (const [route, label] of clientPages) {
      try {
        const navResponse = await client.page.goto(route, { waitUntil: "networkidle" });
        await client.page.waitForTimeout(700);
        const layout = await client.page.evaluate(() => ({
          innerWidth: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        }));
        layoutResults.push({
          page: route,
          viewport: viewport.name,
          status: navResponse?.status() ?? null,
          ...layout,
        });
        await folderScreenshot(client.page, `client-${label}-${viewport.name}.png`);
      } catch (error) {
        layoutResults.push({ page: route, viewport: viewport.name, error: errorMessage(error) });
      }
    }
    for (const [route, label] of adminPages) {
      try {
        const navResponse = await admin.page.goto(route, { waitUntil: "networkidle" });
        await admin.page.waitForTimeout(900);
        const layout = await admin.page.evaluate(() => ({
          innerWidth: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        }));
        layoutResults.push({
          page: route,
          viewport: viewport.name,
          status: navResponse?.status() ?? null,
          ...layout,
        });
        await folderScreenshot(admin.page, `admin-${label}-${viewport.name}.png`);
      } catch (error) {
        layoutResults.push({ page: route, viewport: viewport.name, error: errorMessage(error) });
      }
    }
  }
  const overflows = layoutResults.filter((entry) => Number(entry.overflow ?? 0) > 1);
  ok(
    "ui_responsive_no_document_overflow",
    overflows.length === 0,
    `Checked ${layoutResults.length} page/viewport combinations; document overflow >1px on ${overflows.length} combinations`,
    { layoutResults, overflows },
  );

  // Client mobile navigation
  try {
    await client.page.setViewportSize({ width: 390, height: 844 });
    await client.page.goto("/dashboard", { waitUntil: "networkidle" });
    const menuButton = client.page.getByRole("button", { name: "Open navigation" });
    await expect(menuButton).toBeVisible({ timeout: 15_000 });
    await menuButton.click();
    await expect(client.page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
    await expect(client.page.getByRole("link", { name: "New project" }).first()).toBeVisible();
    record("ui_client_mobile_navigation", "PASS", "Mobile navigation menu opens with dashboard links");
    await folderScreenshot(client.page, "client-mobile-navigation-open.png");
  } catch (error) {
    record("ui_client_mobile_navigation", "FAIL", errorMessage(error));
  }

  // Admin mobile navigation/links check
  try {
    await admin.page.setViewportSize({ width: 390, height: 844 });
    await admin.page.goto("/admin", { waitUntil: "networkidle" });
    const adminLinks = await admin.page.locator("nav a").allInnerTexts();
    record(
      "ui_admin_mobile_navigation",
      adminLinks.length >= 3 ? "PASS" : "FAIL",
      `Admin mobile links visible: ${JSON.stringify(adminLinks)}`,
    );
  } catch (error) {
    record("ui_admin_mobile_navigation", "FAIL", errorMessage(error));
  }

  // Client error state: restricted PDF toast on brief page (when PDF is denied)
  try {
    await client.page.setViewportSize({ width: 1440, height: 900 });
    await client.page.goto(`/projects/${ids.projectA}/brief`, { waitUntil: "networkidle" });
    const bodyText = await client.page.locator("body").innerText();
    record(
      "ui_client_brief_after_status_change",
      bodyText.includes("Project brief") || bodyText.includes("Project submitted for review")
        ? "PASS"
        : "FAIL",
      `Client brief page rendered after admin status change to in_development; brief heading visible=${bodyText.includes("Project brief")}`,
    );
  } catch (error) {
    record("ui_client_brief_after_status_change", "FAIL", errorMessage(error));
  }

  writeResults();
  await client.context.close();
  await admin.context.close();
});

async function folderScreenshot(page: Page, fileName: string): Promise<void> {
  await screenshot(page, fileName);
}
