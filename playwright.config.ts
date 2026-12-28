import { defineConfig, devices } from "@playwright/test";

/**
 * Runs the browser tests against the app and an isolated local Supabase.
 * - `anonymous-customer.spec.ts`: guest projects, privacy between guests, sample project.
 * - `public-portals.spec.ts`: review portal, developer teams, contact masking, no login.
 */
export default defineConfig({
  testDir: "tests/e2e",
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
