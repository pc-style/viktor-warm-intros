import { defineConfig, devices } from "@playwright/test";

const APP_PORT = "4310";
const baseURL = `http://127.0.0.1:${APP_PORT}`;

export default defineConfig({
  // Not *.test.ts or *.spec.ts, which `npm test` would pick up.
  testMatch: "*.e2e.ts",
  outputDir: "../test-results",
  // Every test gets its own cookie, and so its own Convex workspace.
  fullyParallel: true,
  workers: 3,
  forbidOnly: !!process.env.CI,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    actionTimeout: 10_000,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node stack.mjs",
    url: baseURL,
    timeout: 120_000,
    env: { APP_PORT, CONVEX_PORT: "4320", MODEL_PORT: "4330" },
    gracefulShutdown: { signal: "SIGINT", timeout: 10_000 },
  },
});
