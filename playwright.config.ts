import { defineConfig, devices } from "@playwright/test";

/**
 * The default Playwright run executes the customer and admin QA suite in
 * `tests/e2e/customer-admin.spec.ts` against the local app and isolated local
 * Supabase.
 *
 * Other files in `tests/e2e` are legacy specs. They are intentionally out of
 * scope for this QA run: they test admin login/dashboard flows, removed Google
 * OAuth UI, or full AI workflows that need live provider calls. See
 * `tests/e2e/README.md`.
 */
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: /customer-admin\.spec\.ts/,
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
    url: "http://127.0.0.1:3100/login",
    reuseExistingServer: false,
    // Project CRUD E2E runs without live AI calls so it is deterministic.
    // AI analysis is covered by the database integration tests.
    env: { GEMINI_API_KEY: "" },
    timeout: 120_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
