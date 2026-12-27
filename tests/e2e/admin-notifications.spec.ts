import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDateTime } from "../../src/lib/utils";
import {
  assertLocalSupabaseUrl,
  createServiceClient,
  deleteTestUsers,
  getLocalSupabaseConfig,
  loadLocalEnv,
} from "../helpers/local";

/**
 * Local browser acceptance for the Admin notification dashboard.
 *
 * Safety:
 * - Local Supabase only (asserted).
 * - Synthetic client/admin/developer accounts and synthetic notification rows.
 * - No notification flow is invoked. No Retry button is clicked. No retry
 *   endpoint is called.
 * - The app server must be started with EMAIL_PROVIDER=none and a dummy
 *   RESEND_API_KEY/EMAIL_API_URL so no provider request can be made.
 */

loadLocalEnv();
const config = getLocalSupabaseConfig();
assertLocalSupabaseUrl(config.url);

const PASSWORD = "LocalTest123!";
const EVIDENCE_DIR = path.join(os.tmpdir(), "briefly-phase4-evidence");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const accounts = {
  admin: { email: `phase4-admin-${suffix}@example.test`, name: "Phase4 Admin" },
  client: { email: `phase4-client-${suffix}@example.test`, name: "Phase4 Client" },
  developer: { email: `phase4-developer-${suffix}@example.test`, name: "Phase4 Developer" },
};
const projectTitle = `P4 Synthetic Project ${suffix}`;
const notificationIds: string[] = [];
const createdUserIds: string[] = [];
let service: SupabaseClient;

interface SyntheticNotification {
  type: string;
  recipient_email: string;
  subject: string;
  status: string;
  provider: string;
  provider_message_id: string | null;
  attempts: number;
  last_error: string | null;
  idempotency_key: string;
  metadata: Record<string, unknown>;
  sent_at: string | null;
  created_at: string;
}

const rows: Record<"sent" | "failed" | "notConfigured", SyntheticNotification> = {
  sent: {
    type: "submission_confirmation",
    recipient_email: accounts.client.email,
    subject: `Submission received: ${projectTitle}`,
    status: "sent",
    provider: "resend",
    provider_message_id: "local-phase4-message",
    attempts: 3,
    last_error: null,
    idempotency_key: `phase4-${suffix}-sent`,
    metadata: {},
    sent_at: new Date(Date.now() - 60_000).toISOString(),
    created_at: new Date(Date.now() - 120_000).toISOString(),
  },
  failed: {
    type: "developer_review_assignment",
    recipient_email: accounts.developer.email,
    subject: `Project assigned for review: ${projectTitle}`,
    status: "failed",
    provider: "resend",
    provider_message_id: null,
    attempts: 3,
    last_error: "Email provider returned HTTP 500: synthetic local test failure",
    idempotency_key: `phase4-${suffix}-failed`,
    metadata: {},
    sent_at: null,
    created_at: new Date(Date.now() - 240_000).toISOString(),
  },
  notConfigured: {
    type: "submission_accepted",
    recipient_email: accounts.admin.email,
    subject: `Project accepted: ${projectTitle}`,
    status: "not_configured",
    provider: "resend",
    provider_message_id: null,
    attempts: 0,
    last_error: "Email provider credentials are not configured.",
    idempotency_key: `phase4-${suffix}-not-configured`,
    metadata: {},
    sent_at: null,
    created_at: new Date(Date.now() - 360_000).toISOString(),
  },
};

interface BrowserAudit {
  consoleErrors: string[];
  pageErrors: string[];
  failedResponses: string[];
}

function auditPage(page: Page): BrowserAudit {
  const audit: BrowserAudit = { consoleErrors: [], pageErrors: [], failedResponses: [] };
  page.on("console", (message) => {
    if (message.type() === "error") audit.consoleErrors.push(message.text().slice(0, 400));
  });
  page.on("pageerror", (error) => audit.pageErrors.push(error.message.slice(0, 400)));
  page.on("response", (response) => {
    if (response.status() >= 400) {
      audit.failedResponses.push(
        `${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`,
      );
    }
  });
  return audit;
}

function writeEvidence(name: string, data: unknown): void {
  const file = path.join(EVIDENCE_DIR, name);
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
  console.log(`[evidence] ${file}`);
}

async function signInThroughUi(page: Page, email: string): Promise<void> {
  await page.goto("/admin/login", { waitUntil: "networkidle" });
  // Wait for React hydration so the form submit handler is attached.
  await page.waitForFunction(
    () => {
      const input = document.querySelector("#auth-email");
      return Boolean(input) && Object.keys(input as object).some((key) => key.startsWith("__reactProps"));
    },
    undefined,
    { timeout: 60_000 },
  );
  await page.locator("#auth-email").fill(email);
  await page.locator("#auth-password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in to Admin" }).click();
  await page.waitForURL(/\/admin$/, { timeout: 60_000 });
}

async function createSyntheticUser(
  email: string,
  name: string,
  role: "client" | "admin" | "developer",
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
  const check = await service.from("profiles").select("role").eq("id", userId).single();
  expect(check.data?.role).toBe(role);
  return userId;
}

test.describe.configure({ mode: "default" });

test.beforeAll(async () => {
  service = createServiceClient(config);
  await createSyntheticUser(accounts.admin.email, accounts.admin.name, "admin");
  await createSyntheticUser(accounts.client.email, accounts.client.name, "client");
  await createSyntheticUser(accounts.developer.email, accounts.developer.name, "developer");
});

test.afterAll(async () => {
  if (!service) return;
  for (const id of notificationIds) {
    await service.from("email_notifications").delete().eq("id", id);
  }
  await service
    .from("email_notifications")
    .delete()
    .like("idempotency_key", `phase4-${suffix}-%`);
  await deleteTestUsers(service, createdUserIds);
});

test("admin: sign in, loading state, empty state, list, timestamps, retry visibility and responsive layout", async ({
  page,
}) => {
  const audit = auditPage(page);

  const existingCount = await service
    .from("email_notifications")
    .select("id", { count: "exact", head: true });
  await signInThroughUi(page, accounts.admin.email);
  await expect(page).toHaveURL(/\/admin$/);
  console.log("[admin] sign-in reached /admin");

  // Hold the notifications API briefly so the loading state is observable.
  await page.route("**/api/admin/notifications", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue();
  });
  const navigation = page.goto("/admin/notifications");
  await expect(page.getByText("Loading…")).toBeVisible({ timeout: 30_000 });
  console.log("[admin] loading state visible");
  await navigation;
  await page.unroute("**/api/admin/notifications");

  await expect(page.getByRole("heading", { name: "Email delivery" })).toBeVisible();
  if ((existingCount.count ?? 0) === 0) {
    await expect(page.getByText("No notifications yet.")).toBeVisible({ timeout: 30_000 });
    console.log("[admin] empty state visible");
  } else {
    console.log(`[admin] ${existingCount.count} existing notification rows; empty state skipped`);
  }
  await page.screenshot({
    path: path.join(EVIDENCE_DIR, "admin-empty-state.png"),
    fullPage: true,
  });

  // Seed synthetic notification records directly in local Supabase.
  for (const row of Object.values(rows)) {
    const inserted = await service.from("email_notifications").insert(row).select("id").single();
    expect(inserted.error, `insert ${row.status} notification`).toBeNull();
    notificationIds.push(inserted.data!.id as string);
  }

  await page.reload();
  const table = page.locator("table");
  await expect(table).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("No notifications yet.")).toHaveCount(0);

  const headers = (await table.locator("thead th").allInnerTexts()).map((text) => text.trim());
  expect(headers).toEqual([
    "Type",
    "Recipient",
    "Subject",
    "Status",
    "Attempts",
    "Created (UTC)",
    "Sent (UTC)",
    "Error",
    "",
  ]);

  for (const [label, row] of Object.entries(rows)) {
    const tr = page.locator("tbody tr").filter({ hasText: row.recipient_email });
    await expect(tr, `${label} row visible`).toHaveCount(1);
    await expect(tr.locator("td").nth(0)).toHaveText(row.type);
    await expect(tr.locator("td").nth(1)).toHaveText(row.recipient_email);
    await expect(tr.locator("td").nth(2)).toHaveText(row.subject);
    await expect(tr.locator("td").nth(3)).toHaveText(row.status);
    await expect(tr.locator("td").nth(4)).toHaveText(String(row.attempts));
    await expect(tr.locator("td").nth(5)).toHaveText(formatDateTime(row.created_at));
    const createdAttr = await tr.locator("td").nth(5).locator("time").getAttribute("datetime");
    expect(Date.parse(createdAttr ?? "")).toBe(Date.parse(row.created_at));
    if (row.sent_at) {
      await expect(tr.locator("td").nth(6)).toHaveText(formatDateTime(row.sent_at));
      const sentAttr = await tr.locator("td").nth(6).locator("time").getAttribute("datetime");
      expect(Date.parse(sentAttr ?? "")).toBe(Date.parse(row.sent_at));
    } else {
      await expect(tr.locator("td").nth(6)).toHaveText("—");
      await expect(tr.locator("td").nth(6).locator("time")).toHaveCount(0);
    }
    if (row.last_error) {
      await expect(tr.locator("td").nth(7)).toHaveText(row.last_error);
    } else {
      await expect(tr.locator("td").nth(7)).toHaveText("—");
    }
  }

  // Sent notifications must not offer a retry action.
  const sentRow = page.locator("tbody tr").filter({ hasText: rows.sent.recipient_email });
  await expect(sentRow.getByRole("button", { name: "Retry" })).toHaveCount(0);
  // Non-sent rows show the control; it is never clicked.
  const failedRow = page.locator("tbody tr").filter({ hasText: rows.failed.recipient_email });
  const notConfiguredRow = page
    .locator("tbody tr")
    .filter({ hasText: rows.notConfigured.recipient_email });
  await expect(failedRow.getByRole("button", { name: "Retry" })).toHaveCount(1);
  await expect(notConfiguredRow.getByRole("button", { name: "Retry" })).toHaveCount(1);
  console.log("[admin] rows, errors, attempts, timestamps and sent-row retry visibility verified");

  // Admin API returns the records with timestamps.
  const api = await page.evaluate(async () => {
    const response = await fetch("/api/admin/notifications", { cache: "no-store" });
    return { status: response.status, body: await response.json() };
  });
  expect(api.status).toBe(200);
  expect(api.body.success).toBe(true);
  const apiRows = api.body.data as Array<Record<string, unknown>>;
  const sentApi = apiRows.find(
    (r) => r.recipient_email === rows.sent.recipient_email && r.status === "sent",
  );
  expect(sentApi).toBeTruthy();
  expect(typeof sentApi?.created_at).toBe("string");
  expect(typeof sentApi?.sent_at).toBe("string");
  const failedApi = apiRows.find((r) => r.type === "developer_review_assignment");
  expect(typeof failedApi?.created_at).toBe("string");
  expect(failedApi?.sent_at).toBeNull();

  const layouts: Record<string, unknown> = {};
  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    await page.waitForTimeout(250);
    const layout = await page.evaluate(() => {
      const wrapper = document.querySelector("table")?.parentElement;
      return {
        innerWidth: window.innerWidth,
        documentScrollWidth: document.documentElement.scrollWidth,
        tableWrapperClientWidth: wrapper?.clientWidth ?? null,
        tableWrapperScrollWidth: wrapper?.scrollWidth ?? null,
        tableWrapperOverflowX: wrapper ? getComputedStyle(wrapper).overflowX : null,
      };
    });
    const overflow = layout.documentScrollWidth - layout.innerWidth;
    layouts[String(width)] = { ...layout, overflow };
    console.log(`[admin] width=${width} layout=${JSON.stringify(layout)} overflow=${overflow}`);
    await expect(overflow, `document overflow at ${width}px`).toBeLessThanOrEqual(1);
    if (width === 375) {
      // The table itself must still be reachable by scrolling inside its wrapper.
      expect(layout.tableWrapperOverflowX).toBe("auto");
      expect((layout.tableWrapperScrollWidth ?? 0) > (layout.tableWrapperClientWidth ?? 0)).toBe(
        true,
      );
    }
    if (width === 1440) {
      // The table wrapper is intentionally horizontally scrollable whenever its
      // content is wider than the viewport; only page-level overflow is forbidden.
      expect(layout.tableWrapperOverflowX).toBe("auto");
    }
    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `admin-notifications-${width}.png`),
      fullPage: true,
    });
  }

  console.log(`[admin] consoleErrors=${JSON.stringify(audit.consoleErrors)}`);
  console.log(`[admin] pageErrors=${JSON.stringify(audit.pageErrors)}`);
  console.log(`[admin] failedResponses=${JSON.stringify(audit.failedResponses)}`);
  writeEvidence("admin-audit.json", {
    audit,
    layouts,
    rowCount: apiRows.length,
  });
  expect(audit.pageErrors).toEqual([]);
  // Some console warnings (dev CSP eval, Next Date.now) are logged separately.
});

test("guest: admin notification route and API are denied without data", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const audit = auditPage(page);
  await page.goto("/dashboard", { waitUntil: "networkidle" });
  await expect(page.getByText("Guest workspace")).toBeVisible({ timeout: 30_000 });

  const response = await page.goto("/admin/notifications");
  await page.waitForURL(/\/admin\/login/, { timeout: 30_000 });
  console.log(`[guest] /admin/notifications status=${response?.status()} final=${new URL(page.url()).pathname}`);

  const api = await page.evaluate(async () => {
    const res = await fetch("/api/admin/notifications", { cache: "no-store" });
    return { status: res.status, body: await res.json() };
  });
  console.log(`[guest] API status=${api.status} success=${api.body?.success}`);
  expect(api.status).toBe(403);
  expect(api.body.success).toBe(false);

  const text = await page.locator("body").innerText();
  expect(text).not.toContain("Email delivery");
  expect(text).not.toContain(projectTitle);
  expect(text).not.toContain("Submission received");
  expect(text).not.toContain("Project assigned for review");
  expect(text).not.toContain(rows.failed.recipient_email);
  expect(text).not.toContain(rows.notConfigured.recipient_email);

  await page.screenshot({
    path: path.join(EVIDENCE_DIR, "guest-admin-denied.png"),
    fullPage: true,
  });
  writeEvidence("guest-audit.json", {
    audit,
    finalPath: new URL(page.url()).pathname,
    apiStatus: api.status,
    apiBody: api.body,
  });
  console.log(`[guest] consoleErrors=${JSON.stringify(audit.consoleErrors)}`);
  console.log(`[guest] failedResponses=${JSON.stringify(audit.failedResponses)}`);
  expect(audit.pageErrors).toEqual([]);
  await context.close();
});

test("developer: admin login is rejected and notification API stays unauthenticated", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const audit = auditPage(page);
  await page.goto("/admin/login", { waitUntil: "networkidle" });
  await page.waitForFunction(
    () => {
      const input = document.querySelector("#auth-email");
      return Boolean(input) && Object.keys(input as object).some((key) => key.startsWith("__reactProps"));
    },
    undefined,
    { timeout: 60_000 },
  );
  await page.locator("#auth-email").fill(accounts.developer.email);
  await page.locator("#auth-password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in to Admin" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Admin access requires an administrator account." }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/admin\/login$/);

  const api = await page.evaluate(async () => {
    const res = await fetch("/api/admin/notifications", { cache: "no-store" });
    return { status: res.status, body: await res.json() };
  });
  console.log(`[developer] API status=${api.status} success=${api.body?.success}`);
  expect(api.status).toBe(401);
  expect(api.body.success).toBe(false);

  const response = await page.goto("/admin/notifications");
  await page.waitForURL(/\/admin\/login/, { timeout: 30_000 });
  const finalPath = new URL(page.url()).pathname;
  const headingShown = await page.getByRole("heading", { name: "Email delivery" }).count();
  expect(headingShown).toBe(0);

  await page.screenshot({
    path: path.join(EVIDENCE_DIR, "developer-admin-denied.png"),
    fullPage: true,
  });
  writeEvidence("developer-audit.json", {
    audit,
    finalPath,
    dashboardHeadingCount: headingShown,
    apiStatus: api.status,
    apiBody: api.body,
  });
  console.log(`[developer] consoleErrors=${JSON.stringify(audit.consoleErrors)}`);
  console.log(`[developer] failedResponses=${JSON.stringify(audit.failedResponses)}`);
  expect(audit.pageErrors).toEqual([]);
  expect(response?.status()).toBeLessThan(400);
  await context.close();
});

test("unauthenticated: admin page redirects to admin login and API returns 401", async ({ page }) => {
  const response = await page.goto("/admin/notifications");
  await page.waitForURL(/\/admin\/login/, { timeout: 30_000 });
  console.log(`[unauth] /admin/notifications status=${response?.status()} final=${new URL(page.url()).pathname}`);
  const api = await page.evaluate(async () => {
    const res = await fetch("/api/admin/notifications", { cache: "no-store" });
    return { status: res.status, body: await res.json() };
  });
  console.log(`[unauth] API status=${api.status} success=${api.body?.success}`);
  expect(api.status).toBe(401);
  expect(api.body.success).toBe(false);
});
