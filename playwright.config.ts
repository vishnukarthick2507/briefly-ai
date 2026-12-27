import { defineConfig, devices } from "@playwright/test";

/**
 * The Playwright run executes the guest customer and admin E2E suites against
 * the local app and isolated local Supabase:
 * - `anonymous-customer.spec.ts`: guest workspace and admin auth.
 * - `admin-notifications.spec.ts`: admin notification dashboard access.
 * - `acceptance.spec.ts`: guest project ownership and admin mutations.
 *
 * Older specs that still test removed customer signup/login flows are out of
 * scope.
 */
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: /(anonymous-customer|admin-notifications|acceptance)\.spec\.ts/,
  timeout: 300_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    acceptDownloads: true,
  },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100/",
    reuseExistingServer: false,
    // Project creation E2E runs without live AI calls so it is deterministic.
    // The six-agent AI workflow is covered by unit and integration tests.
    env: { GEMINI_API_KEY: "" },
    timeout: 300_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
