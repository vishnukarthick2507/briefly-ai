import crypto from "node:crypto";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  assertLocalSupabaseUrl,
  createServiceClient,
  deleteTestUsers,
  getLocalSupabaseConfig,
  loadLocalEnv,
} from "../helpers/local";

/**
 * The open admin and developer portals (local stack only).
 *
 * No page asks for a login, so these tests check what a visitor can do and,
 * just as important, what stays hidden or locked.
 */

loadLocalEnv();
const config = getLocalSupabaseConfig();
assertLocalSupabaseUrl(config.url);

const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
let service: SupabaseClient;
const ownerIds = new Set<string>();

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
    evidence: "Client input",
    source_type: "initial_input",
    approval_status: "approved",
    priority: "high",
  });
  expect(requirement.error, "seed requirement").toBeNull();

  const now = new Date().toISOString();
  const briefContent = {
    executiveSummary: `Synthetic brief for a test project.`,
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
        evidence: "Client input",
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

async function newGuest(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto("/dashboard");
  await expect(page.getByText("Guest workspace")).toBeVisible();
  return { context, page };
}

/** A guest creates a project and submits its brief from the browser. */
async function submittedProject(browser: Browser, title: string) {
  const guest = await newGuest(browser);
  const response = await guest.context.request.post("/api/projects", {
    data: {
      title,
      description: "A guest project for the review portal.",
      industry: "Hospitality & Food",
      initialIdea: "I want a simple ordering site where local customers can place food orders.",
    },
  });
  expect(response.status()).toBe(201);
  const id = ((await response.json()) as { data: { id: string } }).data.id;
  const row = await service.from("projects").select("user_id").eq("id", id).single();
  const ownerId = row.data!.user_id as string;
  ownerIds.add(ownerId);
  await seedSubmissionReady(id, ownerId);

  await guest.page.goto(`/projects/${id}/brief`);
  await guest.page.getByRole("button", { name: "Submit for review" }).first().click();
  const dialog = guest.page.getByRole("dialog");
  for (const box of await dialog.getByRole("checkbox").all()) await box.check();
  await dialog.getByRole("button", { name: /Submit/ }).last().click();
  await expect(guest.page.getByText("Project submitted for review").first()).toBeVisible();
  return { ...guest, id, ownerId };
}

async function openTeam(browser: Browser, name: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/developer/teams");
  await page.getByRole("button", { name: new RegExp(`^${name} `) }).click();
  await page.waitForURL(/\/developer$/);
  return { context, page };
}

test.beforeAll(() => {
  service = createServiceClient(config);
});

test.afterAll(async () => {
  if (service) await deleteTestUsers(service, [...ownerIds]);
});

test("a submission goes from the client to the admin to the chosen team", async ({ browser }) => {
  const title = `Portal handover ${SUFFIX}`;
  const client = await submittedProject(browser, title);

  const visitor = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const admin = await visitor.newPage();
  const pageErrors: string[] = [];
  admin.on("pageerror", (error) => pageErrors.push(error.message));
  await admin.goto("/admin");
  await expect(admin.getByText(title).first()).toBeVisible();
  await admin.goto(`/admin/projects/${client.id}`);
  const accept = admin.getByRole("button", { name: /Accept & Assign/ });
  await expect(accept).toBeDisabled();
  await admin.locator("#accept-team").selectOption({ label: "Team 2" });
  await accept.click();
  await expect(admin.getByText("Assigned to Team 2").first()).toBeVisible();

  await admin.locator("#project-status").selectOption("in_development");
  await admin.getByRole("button", { name: "Update status" }).click();
  await expect(admin.getByText(/Status updated to in development/i)).toBeVisible();

  await admin.getByRole("button", { name: "Preview PDF" }).click();
  await expect(admin.getByRole("button", { name: "Hide PDF" })).toBeVisible();

  const internal = `Internal only ${SUFFIX}`;
  await admin.getByLabel("Internal message").fill(internal);
  await admin.getByLabel("Internal message").press("Enter");
  await expect(admin.getByText(internal)).toBeVisible();
  const shared = `Hello from the admin ${SUFFIX}`;
  await admin.getByLabel("Type a message").fill(shared);
  await admin.getByRole("button", { name: "Send" }).last().click();
  await expect(admin.getByText(shared)).toBeVisible();
  expect(pageErrors).toEqual([]);

  await client.page.goto(`/projects/${client.id}/conversation`);
  await expect(client.page.getByText(shared)).toBeVisible();
  await expect(client.page.getByText("Team 2").first()).toBeVisible();
  await expect(client.page.getByText(internal)).toHaveCount(0);
  const internalApi = await client.context.request.get(`/api/projects/${client.id}/internal-messages`);
  expect([401, 403, 404]).toContain(internalApi.status());

  const team = await openTeam(browser, "Team 2");
  await expect(team.page.getByText(title).first()).toBeVisible();
  await team.page.goto(`/developer/projects/${client.id}`);
  await expect(team.page.getByRole("heading", { name: title }).first()).toBeVisible();
  await expect(team.page.getByText(internal)).toBeVisible();

  const otherTeam = await openTeam(browser, "Team 5");
  await expect(otherTeam.page.getByText(title)).toHaveCount(0);
  const denied = await otherTeam.context.request.get(`/api/developer/projects/${client.id}`);
  expect([403, 404]).toContain(denied.status());
  for (const c of [client.context, visitor, team.context, otherTeam.context]) await c.close();
});

test("opening a team in the same browser keeps the visitor's own workspace", async ({ browser }) => {
  const title = `Portal same browser ${SUFFIX}`;
  const { context, page, id, ownerId } = await submittedProject(browser, title);

  await page.goto(`/admin/projects/${id}`);
  await page.locator("#accept-team").selectOption({ label: "Team 3" });
  await page.getByRole("button", { name: /Accept & Assign/ }).click();
  await expect(page.getByText("Assigned to Team 3").first()).toBeVisible();

  await page.goto("/developer/teams");
  await page.getByRole("button", { name: /^Team 3 / }).click();
  await page.waitForURL(/\/developer$/);
  await expect(page.getByText(title).first()).toBeVisible();
  await page.goto(`/developer/projects/${id}`);
  const reply = `Hello from the team ${SUFFIX}`;
  await page.getByLabel("Type a message").fill(reply);
  await page.getByLabel("Type a message").press("Enter");
  await expect(page.getByText(reply)).toBeVisible();
  const internal = `Team only ${SUFFIX}`;
  await page.getByLabel("Internal message").fill(internal);
  await page.getByLabel("Internal message").press("Enter");
  await expect(page.getByText(internal)).toBeVisible();
  for (const link of ["Download PDF", "Open tab"]) {
    const href = await page.getByRole("link", { name: link }).getAttribute("href");
    const pdf = await context.request.get(href!);
    expect(pdf.status(), link).toBe(200);
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
  }
  await page.getByRole("button", { name: "Mark In Development" }).click();
  await expect(page.getByText(/status updated to in development/i)).toBeVisible();

  // The client side is still the same guest, sees the reply, and not the internal message.
  await page.goto("/dashboard");
  await expect(page.getByText("Guest workspace")).toBeVisible();
  await expect(page.getByText(title).first()).toBeVisible();
  const session = (await (await context.request.get("/api/auth/session")).json()) as {
    data: { user: { id: string } };
  };
  expect(session.data.user.id).toBe(ownerId);
  await page.goto(`/projects/${id}/conversation`);
  await expect(page.getByText(reply)).toBeVisible();
  await expect(page.getByText(internal)).toHaveCount(0);

  // A project started now belongs to the guest, and leaving the team changes nothing here.
  const next = await context.request.post("/api/projects", {
    data: {
      title: `${title} second`,
      description: "Started after opening a team page.",
      industry: "Hospitality & Food",
      initialIdea: "I want a simple page where local customers can book a table for dinner.",
    },
  });
  expect(next.status()).toBe(201);
  const nextId = ((await next.json()) as { data: { id: string } }).data.id;
  const owner = await service.from("projects").select("user_id").eq("id", nextId).single();
  expect(owner.data!.user_id).toBe(ownerId);
  await page.goto("/developer");
  await page.getByRole("button", { name: "Switch team" }).click();
  await page.waitForURL(/\/developer\/teams$/);
  expect((await context.request.get("/api/developer/projects")).status()).toBe(401);
  expect((await context.request.get(`/api/projects/${nextId}`)).status()).toBe(200);
  await context.close();
});

test("a visitor left in a team by an older visit gets a guest workspace again", async ({ browser }) => {
  const { context, page } = await openTeam(browser, "Team 4");
  // Older versions kept the team session in the visitor's cookie. Recreate that state.
  const project = new URL(config.url).hostname.split(".")[0];
  const cookies = await context.cookies();
  const old = cookies
    .filter((c) => c.name.startsWith("briefly-team-session"))
    .map((c) => ({ ...c, name: c.name.replace("briefly-team-session", `sb-${project}-auth-token`) }));
  expect(old.length).toBeGreaterThan(0);
  await context.clearCookies();
  await context.addCookies(old);
  const before = await (await context.request.get("/api/auth/session")).text();
  expect(before).toContain("team4@briefly-ai.demo");

  await page.goto("/dashboard");
  await expect(page.getByText("Guest workspace")).toBeVisible();
  const after = (await (await context.request.get("/api/auth/session")).json()) as {
    data: { user: { id: string; isAnonymous: boolean } };
  };
  expect(after.data.user.isAnonymous).toBe(true);
  ownerIds.add(after.data.user.id);
  await context.close();
});

test("the admin can reject a submission with a reason", async ({ browser }) => {
  const client = await submittedProject(browser, `Portal rejection ${SUFFIX}`);
  const visitor = await browser.newContext();
  const admin = await visitor.newPage();
  await admin.goto(`/admin/projects/${client.id}`);
  await admin.getByRole("button", { name: "Reject", exact: true }).click();
  const dialog = admin.getByRole("dialog");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await admin.getByRole("button", { name: "Reject", exact: true }).click();
  const reason = `Please add opening hours ${SUFFIX}`;
  await dialog.locator("textarea").fill(reason);
  await dialog.getByRole("button", { name: "Confirm rejection" }).click();
  await expect(dialog).toHaveCount(0);
  await client.page.goto(`/projects/${client.id}/conversation`);
  await expect(client.page.getByText(reason).first()).toBeVisible();
  await client.context.close();
  await visitor.close();
});

test("visitors never receive contact details from the review portal", async ({ browser }) => {
  const client = await submittedProject(browser, `Portal privacy ${SUFFIX}`);
  const email = `real.person.${SUFFIX}@example.test`;
  const phone = "+91 98765 43210";
  const saved = await service
    .from("profiles")
    .update({ email, phone, full_name: "Privacy Check" })
    .eq("id", client.ownerId);
  expect(saved.error).toBeNull();

  const visitor = await browser.newContext();
  const page = await visitor.newPage();
  await page.goto("/admin/clients");
  await expect(page.getByText("Privacy Check").first()).toBeVisible();
  for (const path of [
    "/api/admin/clients?pageSize=100",
    `/api/admin/clients/${client.ownerId}`,
    "/api/admin/users",
    "/api/admin/registered-users",
    "/api/admin/projects",
    `/api/admin/projects/${client.id}`,
    "/api/admin/notifications",
  ]) {
    const response = await visitor.request.get(path);
    expect(response.status(), path).toBe(200);
    const body = await response.text();
    expect(body, path).not.toContain(email);
    expect(body, path).not.toContain("98765 43210");
  }
  // Searching must not confirm a hidden address either.
  const search = await visitor.request.get(`/api/admin/clients?search=${encodeURIComponent(email)}`);
  expect(await search.text()).not.toContain("Privacy Check");
  await client.context.close();
  await visitor.close();
});

test("there is no login, and roles cannot be changed by a visitor", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  for (const [path, target] of [
    ["/login", /\/dashboard$/],
    ["/signup", /\/projects\/new$/],
    ["/admin/login", /\/admin$/],
    ["/developer/login", /\/developer\/teams$/],
  ] as const) {
    await page.goto(path);
    await expect(page).toHaveURL(target);
    await expect(page.locator("input[type=password]")).toHaveCount(0);
  }
  for (const path of ["login", "signup", "password-reset", "update-password"]) {
    const response = await context.request.post(`/api/auth/${path}`, { data: {} });
    expect(response.status(), path).toBe(404);
  }
  const role = await context.request.patch(`/api/admin/users/${crypto.randomUUID()}/role`, {
    data: { role: "admin" },
  });
  expect([401, 403]).toContain(role.status());
  await context.close();
});

test("every admin page opens on desktop and phone without errors", async ({ browser }) => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 375, height: 812 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const path of ["", "/clients", "/registered-users", "/submissions", "/projects", "/developers", "/notifications"]) {
      const response = await page.goto(`/admin${path}`);
      expect(response?.status(), path).toBe(200);
      await expect(page.getByRole("heading").first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} at ${viewport.width}px`).toBeLessThanOrEqual(0);
    }
    expect(errors).toEqual([]);
    await context.close();
  }
});
