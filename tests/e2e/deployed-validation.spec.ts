import { test, expect } from "@playwright/test";

test.describe("Deployed Demo Validation", () => {
  test("login page loads", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible({ timeout: 15000 });
  });

  test("sign up new client", async ({ page }) => {
    await page.goto("/signup");
    await page.locator("#auth-name").fill("Deployed Test User");
    await page.locator("#auth-email").fill(`deployed-test-${Date.now()}@example.test`);
    await page.locator("#auth-password").fill("LocalTest123!");
    await page.locator("#auth-confirm").fill("LocalTest123!");
    await page.locator("#auth-terms").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 30000 });
    await expect(page.getByText(/Deployed Test User/)).toBeVisible({ timeout: 10000 });
  });

  test("client creates project", async ({ page }) => {
    await page.goto("/projects/new");
    await page.locator("#project-title").fill("Deployed Test Project");
    await page.selectOption("#project-industry", "Hospitality & Food");
    await page.locator("#project-description").fill("A test project for deployed validation.");
    await page.locator("#project-initialIdea").fill("I want to build a test application.");
    await page.getByRole("button", { name: "Analyse idea & create project" }).click();
    await page.waitForURL(/\/projects\/[0-9a-f-]{36}/, { timeout: 180000 });
    const reqCount = await page.locator(".requirement-card").count();
    console.log(`Requirements count: ${reqCount}`);
    await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}/);
  });
});
