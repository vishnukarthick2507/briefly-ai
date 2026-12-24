import fs from "node:fs";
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

const createdUserIds: string[] = [];
let admin: SupabaseClient;

const PASSWORD = "LocalTest123!";

interface ApiProject {
  id: string;
  title: string;
  status: string;
  requirements: Array<{ id: string; code: string; approvalStatus: string }>;
  questions: Array<{
    id: string;
    question: string;
    status: string;
    priority: string;
    requirementId: string | null;
    validationStatus: string | null;
  }>;
  briefs: Array<{ id: string; version: number; auditStatus: string }>;
}

async function apiProject(page: Page, projectId: string): Promise<ApiProject> {
  const result = await page.evaluate(async (id) => {
    const response = await fetch(`/api/projects/${id}`, { cache: "no-store" });
    return response.json();
  }, projectId);
  if (!result?.success) throw new Error(`GET project failed: ${JSON.stringify(result)}`);
  return result.data as ApiProject;
}

async function signUpThroughUi(page: Page, email: string, name: string): Promise<void> {
  await page.goto("/signup");
  await page.locator("#auth-name").fill(name);
  await page.locator("#auth-email").fill(email);
  await page.locator("#auth-phone").fill("+15550102001");
  await page.locator("#auth-password").fill(PASSWORD);
  await page.locator("#auth-confirm").fill(PASSWORD);
  await page.locator("#auth-terms").check();
  const navigation = page.waitForURL(/\/dashboard/, { timeout: 30_000 });
  await page.getByRole("button", { name: "Create account" }).click();
  await navigation;
  await expect(page.getByText(name.split(" ")[0]!, { exact: false }).first()).toBeVisible({
    timeout: 30_000,
  });
}

async function answerCurrentQuestion(page: Page, answerText: string): Promise<string | null> {
  const card = page.locator("article[id^='question-']").first();
  await expect(card).toBeVisible({ timeout: 30_000 });
  const questionId = (await card.getAttribute("id"))?.replace("question-", "") ?? null;

  const textarea = card.locator("textarea[aria-label='Answer']");
  if ((await textarea.count()) > 0) {
    await textarea.fill(answerText);
  } else {
    // Choice question: press the first option, then submit.
    const options = card.getByRole("group", { name: "Answer options" }).getByRole("button");
    await options.first().click();
  }

  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/answer") && response.request().method() === "POST",
    { timeout: 120_000 },
  );
  await card.getByRole("button", { name: "Submit answer" }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  return questionId;
}

test.describe.configure({ mode: "serial" });

test.beforeAll(() => {
  admin = createServiceClient(config);
});

test.afterAll(async () => {
  if (admin) await deleteTestUsers(admin, createdUserIds);
});

test("signed-out visitor is redirected to login and sees no demo user", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/, { timeout: 30_000 });
  await expect(page.locator("body")).not.toContainText("Aarav Mehta");
});

test("client signup, interview, requirements, SRS, real PDF and submission work end to end", async ({
  page,
}) => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const email = `briefly-e2e-${suffix}@example.test`;
  const name = "E2E Client";

  await test.step("register a client and reach the workspace", async () => {
    await signUpThroughUi(page, email, name);
    await expect(page).toHaveURL(/\/dashboard/);
    const body = await page.locator("body").innerText();
    expect(body).not.toContain("Aarav Mehta");
  });

  let projectId = "";

  await test.step("create the food delivery project and run the four analysis agents", async () => {
    await page.goto("/projects/new");
    await page.locator("#project-title").fill("QuickBite Food Delivery");
    await page.locator("#project-industry").selectOption("Hospitality & Food");
    await page
      .locator("#project-description")
      .fill("An online food delivery application for local restaurants.");
    await page.locator("#project-initialIdea").fill("I want to build an online food delivery application.");
    await page.getByRole("button", { name: "Analyse idea & create project" }).click();
    await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/, { timeout: 180_000 });
    projectId = page.url().split("/").pop() ?? "";
    expect(projectId).toMatch(/^[0-9a-f-]{36}$/);
    const owner = await admin.from("projects").select("user_id").eq("id", projectId).single();
    if (owner.data?.user_id) createdUserIds.push(owner.data.user_id as string);

    await expect(page.getByText("Next best step")).toBeVisible({ timeout: 60_000 });
    // A transient Gemini outage leaves a safe draft. The retry button completes
    // the same analysis without duplicating rows.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if ((await page.getByText("Analysis needs a retry").count()) === 0) break;
      const retryResponse = page.waitForResponse(
        (response) =>
          response.url().includes("/analyze") && response.request().method() === "POST",
        { timeout: 180_000 },
      );
      await page.getByRole("button", { name: "Run AI analysis" }).click();
      const retry = await retryResponse;
      expect(retry.status()).toBe(200);
      await page.waitForTimeout(500);
    }
    await expect(page.getByText("Analysis needs a retry")).toHaveCount(0);
    const project = await apiProject(page, projectId);
    expect(project.requirements.length).toBeGreaterThan(0);
    expect(["clarification_required", "awaiting_client_review"]).toContain(project.status);
  });

  await test.step("answer the interview one question at a time, including a skipped question", async () => {
    await page.goto(`/projects/${projectId}/questions`);
    const cards = page.locator("article[id^='question-']");
    await expect(cards).toHaveCount(1, { timeout: 30_000 });

    // Incomplete input is blocked by the composer.
    const firstCard = cards.first();
    const textarea = firstCard.locator("textarea[aria-label='Answer']");
    if ((await textarea.count()) > 0) {
      await expect(firstCard.getByRole("button", { name: "Submit answer" })).toBeDisabled();
    }

    const before = await apiProject(page, projectId);
    const firstOpen = before.questions.filter((question) => question.status === "open");
    expect(firstOpen.length).toBeGreaterThan(0);

    const answeredQuestionId = await answerCurrentQuestion(
      page,
      "Customers pay by card or cash on delivery. Restaurants manage their own menus and orders. Launch in one city with standard email and password login.",
    );
    expect(answeredQuestionId).toBeTruthy();

    // One question at a time: at most one open question card is shown.
    await expect
      .poll(async () => cards.count(), { timeout: 30_000 })
      .toBeLessThanOrEqual(1);

    // The answer is saved with its validation result; a follow-up may be added.
    const afterFirst = await apiProject(page, projectId);
    const answered = afterFirst.questions.find((question) => question.id === answeredQuestionId);
    expect(answered?.status).toBe("answered");
    expect(answered?.validationStatus).toBe("accepted");

    // Skip the next open question if there is one. This must not call AI.
    const nextOpen = page.locator("article[id^='question-']").first();
    if ((await nextOpen.count()) > 0) {
      const responsePromise = page.waitForResponse(
        (response) => response.url().includes("/answer") && response.request().method() === "POST",
        { timeout: 60_000 },
      );
      await nextOpen.getByRole("button", { name: "Skip question" }).click();
      const response = await responsePromise;
      expect(response.status()).toBe(200);
      const body = await response.json();
      expect(body.data.plan.validationStatus).toBe("undecided");
    }

    // Answer one more open question if it exists, using a short answer to test validation.
    const secondOpen = page.locator("article[id^='question-']").first();
    if ((await secondOpen.count()) > 0) {
      await answerCurrentQuestion(page, "Yes. Keep it simple and clear for the first release.");
    }
  });

  await test.step("review and approve requirements", async () => {
    await page.goto(`/projects/${projectId}/review`);
    await expect(page.getByText("Approve what is agreed. Reject what is not.")).toBeVisible({
      timeout: 30_000,
    });
    for (let i = 0; i < 30; i += 1) {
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
    const project = await apiProject(page, projectId);
    expect(
      project.requirements.filter((requirement) => requirement.approvalStatus === "approved").length,
    ).toBeGreaterThan(0);
  });

  let briefVersion = 0;

  await test.step("generate the SRS with the Brief and Audit agent", async () => {
    await page.goto(`/projects/${projectId}/brief`);
    const generate = page.getByRole("button", { name: "Generate project brief" });
    await expect(generate).toBeVisible({ timeout: 30_000 });
    const responsePromise = page.waitForResponse(
      (response) =>
        response.url().includes("/generate-brief") && response.request().method() === "POST",
      { timeout: 180_000 },
    );
    await generate.click();
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    const body = await response.json();
    briefVersion = body.data.version as number;
    expect(briefVersion).toBe(1);
    await expect(page.getByText(`Project brief · Version ${briefVersion}`)).toBeVisible({
      timeout: 30_000,
    });
    // The document shows core SRS sections.
    await expect(page.getByText("Project overview", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("Functional requirements", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("Acceptance criteria", { exact: false }).first()).toBeVisible();
  });

  await test.step("download the real PDF from the server endpoint", async () => {
    const responsePromise = page.waitForResponse(
      (response) =>
        response.url().includes("/brief/pdf") && response.request().method() === "GET",
      { timeout: 60_000 },
    );
    const downloadPromise = page.waitForEvent("download", { timeout: 60_000 });
    await page.getByRole("button", { name: "Download PDF" }).click();
    const [response, download] = await Promise.all([responsePromise, downloadPromise]);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"] ?? "").toContain("application/pdf");
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    const buffer = fs.readFileSync(filePath!);
    expect(buffer.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(buffer.length).toBeGreaterThan(1000);
  });

  await test.step("submit the brief for developer review", async () => {
    await page.getByRole("button", { name: "Submit for review" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const checkboxes = dialog.getByRole("checkbox");
    await expect(checkboxes).toHaveCount(3);
    for (let i = 0; i < 3; i += 1) await checkboxes.nth(i).check();
    const responsePromise = page.waitForResponse(
      (response) => response.url().includes("/submit") && response.request().method() === "POST",
      { timeout: 60_000 },
    );
    await dialog.getByRole("button", { name: "Submit for review" }).click();
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    await expect(page.getByText("Project submitted for review").first()).toBeVisible({ timeout: 30_000 });
    const project = await apiProject(page, projectId);
    expect(project.status).toBe("submitted_for_review");
  });

  await test.step("verify the complete project data and audit history in Supabase", async () => {
    const projectRow = await admin
      .from("projects")
      .select("id, user_id, status, submitted_at, submitted_brief_id, submitted_brief_version")
      .eq("id", projectId)
      .single();
    expect(projectRow.error).toBeNull();
    expect(projectRow.data?.status).toBe("submitted_for_review");
    expect(projectRow.data?.submitted_at).toBeTruthy();
    expect(projectRow.data?.submitted_brief_id).toBeTruthy();
    expect(projectRow.data?.submitted_brief_version).toBe(briefVersion);

    const requirements = await admin
      .from("requirements")
      .select("id, code")
      .eq("project_id", projectId);
    expect(requirements.error).toBeNull();
    expect((requirements.data ?? []).length).toBeGreaterThan(0);

    const questions = await admin
      .from("questions")
      .select("id")
      .eq("project_id", projectId);
    expect(questions.error).toBeNull();
    expect((questions.data ?? []).length).toBeGreaterThan(0);
    const questionIds = (questions.data ?? []).map((row) => row.id as string);

    const answers = await admin
      .from("answers")
      .select("id, validation_status")
      .in("question_id", questionIds);
    expect(answers.error).toBeNull();
    expect((answers.data ?? []).length).toBeGreaterThan(0);
    expect((answers.data ?? []).some((row) => row.validation_status === "accepted")).toBe(true);

    const briefs = await admin.from("briefs").select("id, version, content").eq("project_id", projectId);
    expect(briefs.error).toBeNull();
    expect((briefs.data ?? []).some((row) => row.version === briefVersion)).toBe(true);
    const briefContent = (briefs.data ?? []).find((row) => row.version === briefVersion)?.content as
      | Record<string, unknown>
      | undefined;
    expect(briefContent).toBeTruthy();
    expect(Array.isArray(briefContent?.functionalRequirements)).toBe(true);

    const submissions = await admin
      .from("project_submissions")
      .select("id, brief_id, brief_version, checklist")
      .eq("project_id", projectId);
    expect(submissions.error).toBeNull();
    expect(submissions.data?.length).toBe(1);
    expect(submissions.data?.[0]?.brief_version).toBe(briefVersion);
    expect(submissions.data?.[0]?.checklist).toMatchObject({
      briefReviewed: true,
      unresolvedUnderstood: true,
      scopeConfirmed: true,
    });

    const audits = await admin
      .from("audit_events")
      .select("event_type")
      .eq("project_id", projectId);
    expect(audits.error).toBeNull();
    const eventTypes = new Set((audits.data ?? []).map((row) => row.event_type as string));
    for (const expected of [
      "analysis_completed",
      "answer_submitted",
      "brief_generated",
      "brief_audited",
      "brief_submitted",
    ]) {
      expect(eventTypes.has(expected)).toBe(true);
    }

    const executions = await admin
      .from("ai_executions")
      .select("stage, status")
      .eq("project_id", projectId);
    expect(executions.error).toBeNull();
    const stages = new Set((executions.data ?? []).map((row) => row.stage as string));
    for (const expected of [
      "requirement_analyzer",
      "requirement_classifier",
      "gap_risk",
      "question_generator",
      "answer_validator",
      "brief_generation_audit",
    ]) {
      expect(stages.has(expected)).toBe(true);
    }
  });
});

test("draft project left by a failed analysis can be retried once and only once", async ({ page }) => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const email = `briefly-retry-${suffix}@example.test`;
  const password = PASSWORD;

  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Retry Client" },
  });
  expect(created.error).toBeNull();
  const userId = created.data.user!.id;
  createdUserIds.push(userId);

  await page.goto("/login");
  await page.locator("#auth-email").fill(email);
  await page.locator("#auth-password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });

  const draftId = crypto.randomUUID();
  const inserted = await admin.from("projects").insert({
    id: draftId,
    user_id: userId,
    title: "Retry Draft Project",
    description: "A draft left behind after an AI failure.",
    industry: "Food delivery",
    initial_idea: "I want to build an online food delivery application.",
    status: "draft",
  });
  expect(inserted.error).toBeNull();

  await page.goto(`/projects/${draftId}`);
  await expect(page.getByText("Analysis needs a retry")).toBeVisible({ timeout: 30_000 });
  const responsePromise = page.waitForResponse(
    (response) => response.url().includes("/analyze") && response.request().method() === "POST",
    { timeout: 180_000 },
  );
  await page.getByRole("button", { name: "Run AI analysis" }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  await expect(page.getByText("Analysis needs a retry")).toHaveCount(0, { timeout: 30_000 });

  const after = await apiProject(page, draftId);
  expect(after.requirements.length).toBeGreaterThan(0);
  expect(["clarification_required", "awaiting_client_review"]).toContain(after.status);

  // A second analyze call is rejected and adds nothing.
  const second = await page.evaluate(async (id) => {
    const response = await fetch(`/api/projects/${id}/analyze`, { method: "POST" });
    return { status: response.status, body: await response.json() };
  }, draftId);
  expect(second.status).toBe(409);
  expect(second.body.success).toBe(false);

  const requirementCount = await admin
    .from("requirements")
    .select("id", { count: "exact", head: true })
    .eq("project_id", draftId);
  expect(requirementCount.count).toBe(after.requirements.length);
});
