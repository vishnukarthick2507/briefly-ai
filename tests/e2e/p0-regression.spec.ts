import crypto from "node:crypto";
import fs from "node:fs";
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

loadLocalEnv();
const config = getLocalSupabaseConfig();
assertLocalSupabaseUrl(config.url);

const PASSWORD = "LocalTest123!";
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const EVIDENCE_DIR = path.join(process.cwd(), "docs", "p0-evidence");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const emails = {
  admin: `p0-admin-${SUFFIX}@example.test`,
  developer: `p0-developer-${SUFFIX}@example.test`,
  clientA: `p0-client-a-${SUFFIX}@example.test`,
  clientB: `p0-client-b-${SUFFIX}@example.test`,
};
const names = {
  admin: "P0 Admin",
  developer: "P0 Developer",
  clientA: "P0 Client A",
  clientB: "P0 Client B",
};
const projectATitle = `P0 Regression Project A ${SUFFIX}`;
const projectBTitle = `P0 Regression Project B ${SUFFIX}`;
const savedAnswer = "Card and cash on delivery.";
const openQuestion = "Which city launches first?";
const newAnswer = "Launch in Seattle first, then expand to Portland next year.";
const internalNote = `P0 SECRET INTERNAL NOTE ${SUFFIX}`;

const createdUserIds: string[] = [];
const projectIds: string[] = [];
let service: SupabaseClient;
let adminId = "";
let developerId = "";
let clientAId = "";
let clientBId = "";
let projectAId = "";
let projectBId = "";
let projectCId = "";
const observation: Record<string, unknown> = {};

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
    .update({ role, ...(extra ?? {}) })
    .eq("id", userId);
  expect(updated.error, `set synthetic ${role} profile`).toBeNull();
  return userId;
}

async function seedProject(
  ownerId: string,
  title: string,
  code: string,
  status = "awaiting_client_review",
): Promise<{ projectId: string; requirementId: string }> {
  const projectId = crypto.randomUUID();
  projectIds.push(projectId);
  const insertedProject = await service.from("projects").insert({
    id: projectId,
    user_id: ownerId,
    title,
    description: "Synthetic project used only for local P0 regression checks.",
    industry: "SaaS & Technology",
    initial_idea: "I want to build a synthetic ordering portal for local P0 regression testing.",
    status,
  });
  expect(insertedProject.error, "insert synthetic project").toBeNull();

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
    code,
    title: "Online ordering",
    description: "Customers can place orders online.",
    category: "functional",
    status: "confirmed",
    evidence: "Synthetic client input",
    source_type: "initial_input",
    approval_status: "approved",
    priority: "high",
  });
  expect(requirement.error, "insert requirement").toBeNull();
  return { projectId, requirementId };
}

async function seedConversationAndBrief(
  projectId: string,
  ownerId: string,
  requirementId: string,
  code: string,
  includeConversation: boolean,
): Promise<{ answeredQuestionId: string; openQuestionText: string }> {
  let answeredQuestionId = "";
  const openQuestionText = includeConversation ? openQuestion : `Open question for ${code}`;
  const now = new Date().toISOString();

  if (includeConversation) {
    answeredQuestionId = crypto.randomUUID();
    const answeredQuestion = await service.from("questions").insert({
      id: answeredQuestionId,
      project_id: projectId,
      requirement_id: requirementId,
      question: "What payment methods should be supported?",
      reason: "Payment scope must be confirmed.",
      priority: "high",
      answer_type: "text",
      status: "answered",
      answered_at: now,
    });
    expect(answeredQuestion.error, "insert answered question").toBeNull();
    const answer = await service.from("answers").insert({
      question_id: answeredQuestionId,
      answer: savedAnswer,
      answer_status: "answered",
      validation_status: "accepted",
      validation_notes: "Saved synthetic answer",
      answered_by: ownerId,
      created_at: now,
    });
    expect(answer.error, "insert saved answer").toBeNull();
  }

  const openId = crypto.randomUUID();
  const open = await service.from("questions").insert({
    id: openId,
    project_id: projectId,
    requirement_id: requirementId,
    question: openQuestionText,
    reason: "Launch scope must be confirmed.",
    priority: "high",
    answer_type: "text",
    status: "open",
  });
  expect(open.error, "insert open question").toBeNull();

  const requirement = {
    id: requirementId,
    code,
    title: "Online ordering",
    description: "Customers can place orders online.",
    status: "confirmed",
    approvalStatus: "approved",
    priority: "high",
    evidence: "Synthetic client input",
    category: "functional",
    sourceType: "initial_input",
  };
  const content = {
    executiveSummary: `Synthetic P0 regression brief for ${code}.`,
    businessObjective: "Enable online ordering for local customers.",
    problemStatement: "Orders are currently taken by phone only.",
    targetUsers: ["Customers", "Restaurant staff"],
    scope: ["Online ordering"],
    outOfScope: ["Native mobile applications"],
    functionalRequirements: [requirement],
    nonFunctionalRequirements: [],
    technicalConstraints: ["Web application"],
    dependencies: ["Payment provider"],
    acceptanceCriteria: ["Orders appear in the staff dashboard"],
    risks: [],
    assumptions: [],
    unresolvedQuestions: [],
  };
  const audit = {
    missingSections: [],
    unsupportedClaims: [],
    unapprovedAssumptions: 0,
    pendingApprovals: 0,
    unresolvedHighPriorityQuestions: 0,
    unresolvedQuestions: 0,
    recommendations: [],
    checkedAt: now,
  };
  const brief = await service.from("briefs").insert({
    project_id: projectId,
    version: 1,
    content,
    audit_status: "pass",
    audit_report: audit,
    created_by: ownerId,
  });
  expect(brief.error, "insert synthetic brief").toBeNull();
  return { answeredQuestionId, openQuestionText };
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

async function apiFetch(
  page: Page,
  apiPath: string,
): Promise<{ status: number; contentType: string; prefix: string; bytes: number; body: unknown }> {
  return page.evaluate(async (target) => {
    const response = await fetch(target, { cache: "no-store", credentials: "same-origin" });
    const contentType = response.headers.get("content-type") ?? "";
    const buffer = new Uint8Array(await response.arrayBuffer());
    const prefix = String.fromCharCode(...buffer.slice(0, 5));
    let body: unknown = null;
    if (contentType.includes("application/json")) {
      body = JSON.parse(new TextDecoder().decode(buffer));
    } else {
      body = {};
    }
    return { status: response.status, contentType, prefix, bytes: buffer.length, body };
  }, apiPath);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  service = createServiceClient(config);
  adminId = await createSyntheticUser(emails.admin, names.admin, "admin");
  developerId = await createSyntheticUser(emails.developer, names.developer, "developer");
  clientAId = await createSyntheticUser(emails.clientA, names.clientA, "client", {
    phone: "+15550104001",
    company: "P0 Client A Co",
  });
  clientBId = await createSyntheticUser(emails.clientB, names.clientB, "client", {
    phone: "+15550104002",
    company: "P0 Client B Co",
  });

  const a = await seedProject(clientAId, projectATitle, "REQ-A01");
  projectAId = a.projectId;
  const b = await seedProject(clientBId, projectBTitle, "REQ-B01");
  projectBId = b.projectId;

  const c = await seedProject(clientAId, `P0 Demo Accepted Project ${SUFFIX}`, "REQ-C01");
  projectCId = c.projectId;

  await seedConversationAndBrief(projectAId, clientAId, a.requirementId, "REQ-A01", true);
  await seedConversationAndBrief(projectBId, clientBId, b.requirementId, "REQ-B01", false);
  await seedConversationAndBrief(projectCId, clientAId, c.requirementId, "REQ-C01", false);

  // Move the synthetic accepted project through valid workflow states while no
  // browser session is attached (service-role seed for the admin demo test).
  const now = new Date().toISOString();
  const submitted = await service
    .from("projects")
    .update({ status: "submitted_for_review", submitted_at: now, submitted_brief_version: 1 })
    .eq("id", projectCId);
  expect(submitted.error, "seed submitted status").toBeNull();
  const accepted = await service.from("projects").update({ status: "accepted" }).eq("id", projectCId);
  expect(accepted.error, "seed accepted status").toBeNull();

  const note = await service.from("developer_notes").insert({
    project_id: projectAId,
    author_id: adminId,
    body: internalNote,
  });
  expect(note.error, "insert internal note").toBeNull();
});

test.afterAll(async () => {
  observation.timestamp = new Date().toISOString();
  observation.accounts = { adminId, developerId, clientAId, clientBId };
  observation.projects = { projectAId, projectBId, projectCId };
  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "p0-results.json"),
    JSON.stringify(observation, null, 2),
  );

  if (!service) return;
  for (const projectId of projectIds) {
    const questions = await service.from("questions").select("id").eq("project_id", projectId);
    const questionIds = (questions.data ?? []).map((row) => row.id as string);
    if (questionIds.length > 0) {
      await service.from("answers").delete().in("question_id", questionIds);
    }
    await service.from("developer_notes").delete().eq("project_id", projectId);
    await service.from("briefs").delete().eq("project_id", projectId);
    await service.from("questions").delete().eq("project_id", projectId);
    await service.from("requirements").delete().eq("project_id", projectId);
  }
  await deleteTestUsers(service, createdUserIds);
  await service.from("email_notifications").delete().like("recipient_email", "p0-%");
});

test("admin login page, redirects, logout and protected routes", async ({ browser }) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const docs: string[] = [];
  page.on("response", (response) => {
    if (response.status() >= 300 && response.status() < 400) {
      docs.push(`${response.status()} ${new URL(response.url()).pathname}${new URL(response.url()).search}`);
    }
  });

  // Unauthenticated admin route must land on /admin/login without a redirect loop.
  const response = await page.goto("/admin", { waitUntil: "networkidle" });
  const unauthUrl = page.url();
  console.log(`[P0] unauth /admin -> ${unauthUrl} status=${response?.status()} redirects=${JSON.stringify(docs)}`);
  expect(new URL(unauthUrl).pathname).toBe("/admin/login");
  expect(unauthUrl).toContain("next=%2Fadmin");
  await waitForHydration(page, "#auth-email");
  await page.screenshot({ path: path.join(EVIDENCE_DIR, "admin-login.png"), fullPage: true });

  // Direct /admin/login also renders.
  const direct = await page.goto("/admin/login", { waitUntil: "networkidle" });
  expect(direct?.status()).toBe(200);
  expect(new URL(page.url()).pathname).toBe("/admin/login");

  // Admin signs in through /admin/login and reaches /admin.
  const loginStatus = await signInViaUi(page, "/admin/login", emails.admin);
  expect(loginStatus).toBe(200);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByText("Total Clients")).toBeVisible({ timeout: 30_000 });
  const adminApi = await apiFetch(page, "/api/admin/clients");
  expect(adminApi.status).toBe(200);
  await page.screenshot({ path: path.join(EVIDENCE_DIR, "admin-dashboard.png"), fullPage: true });
  observation.adminLogin = { unauthUrl, directStatus: direct?.status(), loginStatus, finalUrl: page.url(), adminClientsApi: adminApi.status };

  // Admin PDF access for both synthetic projects.
  const adminPdfA = await apiFetch(page, `/api/projects/${projectAId}/brief/pdf`);
  const adminPdfB = await apiFetch(page, `/api/projects/${projectBId}/brief/pdf`);
  expect(adminPdfA.status).toBe(200);
  expect(adminPdfA.contentType).toContain("application/pdf");
  expect(adminPdfA.prefix).toBe("%PDF-");
  expect(adminPdfB.status).toBe(200);
  observation.adminPdf = { a: adminPdfA.status, b: adminPdfB.status, bytes: adminPdfA.bytes };

  // Admin UI logout must end the session and block admin routes.
  const logoutResponsePromise = page.waitForResponse(
    (res) => res.url().includes("/api/auth/logout") && res.request().method() === "POST",
    { timeout: 30_000 },
  );
  await page.getByRole("button", { name: "Logout" }).click();
  const logoutResponse = await logoutResponsePromise;
  expect(logoutResponse.status()).toBe(200);
  await page.waitForURL(/\/admin\/login/, { timeout: 30_000 });
  const afterLogoutAdminApi = await apiFetch(page, "/api/admin/users");
  expect(afterLogoutAdminApi.status).toBe(401);
  await page.goto("/admin", { waitUntil: "networkidle" });
  expect(new URL(page.url()).pathname).toBe("/admin/login");
  await page.screenshot({ path: path.join(EVIDENCE_DIR, "admin-after-logout.png"), fullPage: true });
  observation.adminLogout = { status: logoutResponse.status(), afterLogoutApi: afterLogoutAdminApi.status, finalUrl: page.url() };
  await context.close();

  // Client account cannot access admin routes or APIs.
  const clientContext = await browser.newContext();
  const clientPage = await clientContext.newPage();
  expect(await signInViaUi(clientPage, "/login", emails.clientB)).toBe(200);
  await clientPage.goto("/admin", { waitUntil: "networkidle" });
  expect(new URL(clientPage.url()).pathname).toBe("/dashboard");
  await clientPage.goto("/admin/clients", { waitUntil: "networkidle" });
  expect(new URL(clientPage.url()).pathname).toBe("/dashboard");
  const clientAdminApi = await apiFetch(clientPage, "/api/admin/projects");
  expect(clientAdminApi.status).toBe(403);
  observation.nonAdmin = { redirectedTo: clientPage.url(), adminApiStatus: clientAdminApi.status };
  await clientContext.close();
});

test("conversation route loads, restores history, submits and handles bad ids", async ({ browser }) => {
  test.setTimeout(240_000);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message.slice(0, 300)));

  expect(await signInViaUi(page, "/login", emails.clientA)).toBe(200);
  await expect(page).toHaveURL(/\/dashboard/);

  await page.goto(`/projects/${projectAId}/conversation`, { waitUntil: "networkidle" });
  await expect(page.getByText("AI Clarification Questions")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("What payment methods should be supported?")).toBeVisible();
  await expect(page.getByText(savedAnswer)).toBeVisible();
  await expect(page.getByText(openQuestion)).toBeVisible();
  await page.screenshot({ path: path.join(EVIDENCE_DIR, "conversation-restored.png"), fullPage: true });

  // Refresh must restore the same history.
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByText("AI Clarification Questions")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(savedAnswer)).toBeVisible();
  await expect(page.getByText(openQuestion)).toBeVisible();

  // Submit a new answer through the conversation UI. Retry once on provider 5xx.
  let answerStatus = 0;
  let answerBody: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const input = page.getByLabel("Answer the current question");
    await expect(input).toBeVisible({ timeout: 30_000 });
    await input.fill(newAnswer);
    const responsePromise = page.waitForResponse(
      (res) => res.url().includes("/answer") && res.request().method() === "POST",
      { timeout: 120_000 },
    );
    await page.getByRole("button", { name: "Send" }).click();
    const answerResponse = await responsePromise;
    answerStatus = answerResponse.status();
    answerBody = await answerResponse.json().catch(() => null);
    console.log(`[P0] conversation answer attempt=${attempt + 1} status=${answerStatus}`);
    if (answerStatus === 200) break;
    await page.waitForTimeout(2500);
  }
  expect(answerStatus).toBe(200);
  await expect(page.locator(".conversation-messages")).toContainText(newAnswer, { timeout: 30_000 });
  await page.waitForTimeout(800);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator(".conversation-messages")).toContainText(newAnswer, { timeout: 30_000 });
  await page.screenshot({ path: path.join(EVIDENCE_DIR, "conversation-after-answer.png"), fullPage: true });

  const projectAfter = await apiFetch(page, `/api/projects/${projectAId}`);
  observation.conversation = {
    answerStatus,
    answerBody,
    pageErrors,
    restoredAfterReload: true,
    projectStatus: (projectAfter.body as { data?: { status?: string } })?.data?.status,
  };

  // Missing and invalid project ids must show a friendly not-found state.
  for (const badId of ["00000000-0000-0000-0000-000000000000", "not-a-uuid"]) {
    await page.goto(`/projects/${badId}/conversation`, { waitUntil: "networkidle" });
    await expect(page.getByText("Project not found").first()).toBeVisible({ timeout: 30_000 });
    const text = await page.locator("body").innerText();
    expect(text).not.toContain("used `params.id`");
  }
  await page.screenshot({ path: path.join(EVIDENCE_DIR, "conversation-missing.png"), fullPage: true });
  await context.close();
});

test("client PDF access is owner/admin scoped and excludes internal notes", async ({ browser }) => {
  test.setTimeout(180_000);
  const clientContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await clientContext.newPage();
  expect(await signInViaUi(page, "/login", emails.clientA)).toBe(200);

  // Client A can fetch their own PDF.
  const ownPdf = await apiFetch(page, `/api/projects/${projectAId}/brief/pdf`);
  expect(ownPdf.status).toBe(200);
  expect(ownPdf.contentType).toContain("application/pdf");
  expect(ownPdf.prefix).toBe("%PDF-");
  expect(ownPdf.bytes).toBeGreaterThan(1000);

  // Internal admin note must not be present in the client PDF.
  const pdfText = await page.evaluate(async (id) => {
    const response = await fetch(`/api/projects/${id}/brief/pdf`, { cache: "no-store" });
    const buffer = new Uint8Array(await response.arrayBuffer());
    return new TextDecoder("latin1").decode(buffer);
  }, projectAId);
  expect(pdfText.includes(internalNote)).toBe(false);
  expect(pdfText.includes("P0 SECRET INTERNAL NOTE")).toBe(false);

  // Download button in the client brief UI must work.
  await page.goto(`/projects/${projectAId}/brief`, { waitUntil: "networkidle" });
  const downloadButton = page.getByRole("button", { name: "Download PDF" });
  await expect(downloadButton).toBeVisible({ timeout: 30_000 });
  const responsePromise = page.waitForResponse(
    (res) => res.url().includes(`/projects/${projectAId}/brief/pdf`) && res.request().method() === "GET",
    { timeout: 30_000 },
  );
  const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
  await downloadButton.click();
  const [downloadResponse, download] = await Promise.all([responsePromise, downloadPromise]);
  expect(downloadResponse.status()).toBe(200);
  expect(downloadResponse.headers()["content-type"] ?? "").toContain("application/pdf");
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  const savePath = path.join(EVIDENCE_DIR, "client-brief.pdf");
  await download.saveAs(savePath);
  const bytes = fs.readFileSync(savePath);
  expect(bytes.subarray(0, 5).toString("utf8")).toBe("%PDF-");
  expect(bytes.length).toBeGreaterThan(1000);
  await page.screenshot({ path: path.join(EVIDENCE_DIR, "client-brief-pdf.png"), fullPage: true });

  // Client A cannot access Client B's PDF.
  const crossPdf = await apiFetch(page, `/api/projects/${projectBId}/brief/pdf`);
  expect([403, 404]).toContain(crossPdf.status);

  // Client B can access their own PDF but not Client A's.
  const clientBContext = await browser.newContext();
  const clientBPage = await clientBContext.newPage();
  expect(await signInViaUi(clientBPage, "/login", emails.clientB)).toBe(200);
  const ownBPdf = await apiFetch(clientBPage, `/api/projects/${projectBId}/brief/pdf`);
  expect(ownBPdf.status).toBe(200);
  const crossFromB = await apiFetch(clientBPage, `/api/projects/${projectAId}/brief/pdf`);
  expect([403, 404]).toContain(crossFromB.status);
  await clientBContext.close();

  // Developer is not an owner/admin: PDF denied.
  const devContext = await browser.newContext();
  const devPage = await devContext.newPage();
  expect(await signInViaUi(devPage, "/login", emails.developer)).toBe(200);
  const devPdf = await apiFetch(devPage, `/api/projects/${projectAId}/brief/pdf`);
  expect([403, 404]).toContain(devPdf.status);
  await devContext.close();

  // Unauthenticated user is rejected.
  const anonContext = await browser.newContext();
  const anonPdf = await anonContext.request.get(`/api/projects/${projectAId}/brief/pdf`);
  expect(anonPdf.status()).toBe(401);
  await anonContext.close();

  observation.pdf = {
    ownA: ownPdf.status,
    ownABytes: ownPdf.bytes,
    crossAtoB: crossPdf.status,
    ownB: ownBPdf.status,
    crossBtoA: crossFromB.status,
    developer: devPdf.status,
    anon: anonPdf.status(),
    uiDownloadStatus: downloadResponse.status(),
    uiBytes: bytes.length,
    internalNoteExcluded: true,
  };
  await clientContext.close();
});

test("admin demo workflow: projects list, client detail, assignment and status update", async ({ browser }) => {
  test.setTimeout(180_000);
  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const adminPage = await adminContext.newPage();
  expect(await signInViaUi(adminPage, "/admin/login", emails.admin)).toBe(200);
  await expect(adminPage).toHaveURL(/\/admin$/);

  // Projects list route and link to the accepted synthetic project.
  await adminPage.goto("/admin/projects", { waitUntil: "networkidle" });
  await expect(adminPage.getByRole("heading", { name: "Projects" }).first()).toBeVisible({ timeout: 30_000 });
  const projectRowLink = adminPage.getByRole("link", { name: `P0 Demo Accepted Project ${SUFFIX}` });
  await expect(projectRowLink).toBeVisible({ timeout: 30_000 });
  await projectRowLink.click();
  await adminPage.waitForURL(new RegExp(`/admin/projects/${projectCId}$`), { timeout: 30_000 });
  await expect(adminPage.getByRole("heading", { name: `P0 Demo Accepted Project ${SUFFIX}` })).toBeVisible({ timeout: 30_000 });

  // Assign the synthetic developer through the admin UI.
  await adminPage.locator("#assign-developer").selectOption(developerId);
  await adminPage.getByRole("button", { name: "Assign developer" }).click();
  await expect(adminPage.locator("p[role='status']")).toContainText("Developer assigned", { timeout: 30_000 });
  const assignedRow = await service.from("projects").select("assigned_developer_id").eq("id", projectCId).single();
  expect(assignedRow.data?.assigned_developer_id).toBe(developerId);
  await expect(adminPage.getByText(/Current developer: P0 Developer/)).toBeVisible();

  // Update status through the admin UI.
  await adminPage.locator("#project-status").selectOption("in_development");
  await adminPage.getByRole("button", { name: "Update status" }).click();
  await expect(adminPage.locator("p[role='status']")).toContainText("Status updated", { timeout: 30_000 });
  const statusRow = await service.from("projects").select("status").eq("id", projectCId).single();
  expect(statusRow.data?.status).toBe("in_development");
  await expect(adminPage.getByText(/Current status: in_development/)).toBeVisible();
  await adminPage.screenshot({ path: path.join(EVIDENCE_DIR, "admin-project-actions.png"), fullPage: true });

  // Client detail page renders, shows phone/company and only this client's projects.
  await adminPage.goto("/admin/clients", { waitUntil: "networkidle" });
  await adminPage.getByLabel("Search clients").fill(emails.clientA);
  const clientRow = adminPage.locator("tbody tr").filter({ hasText: emails.clientA }).first();
  await expect(clientRow).toBeVisible({ timeout: 30_000 });
  await clientRow.getByRole("button", { name: "View details" }).click();
  await adminPage.waitForURL(new RegExp(`/admin/clients/${clientAId}$`), { timeout: 30_000 });
  await expect(adminPage.getByRole("heading", { name: names.clientA })).toBeVisible({ timeout: 30_000 });
  const detailText = await adminPage.locator("body").innerText();
  expect(detailText).toContain("+15550104001");
  expect(detailText).toContain("P0 Client A Co");
  expect(detailText).toContain(`P0 Regression Project A ${SUFFIX}`);
  expect(detailText).toContain(`P0 Demo Accepted Project ${SUFFIX}`);
  expect(detailText).not.toContain(projectBTitle);
  await adminPage.screenshot({ path: path.join(EVIDENCE_DIR, "admin-client-detail.png"), fullPage: true });

  // The client sees the status change and the assigned developer id.
  const clientContext = await browser.newContext();
  const clientPage = await clientContext.newPage();
  expect(await signInViaUi(clientPage, "/login", emails.clientA)).toBe(200);
  await clientPage.goto(`/projects/${projectCId}`, { waitUntil: "networkidle" });
  const clientOverviewText = await clientPage.locator("body").innerText();
  expect(clientOverviewText).toContain("In development");
  const clientProject = await apiFetch(clientPage, `/api/projects/${projectCId}`);
  expect((clientProject.body as { data?: { status?: string; assignedDeveloperId?: string } })?.data?.status).toBe("in_development");
  expect((clientProject.body as { data?: { assignedDeveloperId?: string } })?.data?.assignedDeveloperId).toBe(developerId);
  await clientContext.close();

  observation.adminWorkflow = {
    projectCId,
    assignedDeveloperId: assignedRow.data?.assigned_developer_id,
    status: statusRow.data?.status,
    clientDetailRendered: true,
    clientVisibleStatus: "In development",
  };
  await adminContext.close();
});
