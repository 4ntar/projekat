// Playwright runs against the e2e stack (e2e/support/env.ts) in the locally installed Google Chrome
// (`channel: "chrome"`), so no browser binaries are downloaded. Map tiles come from the blank local
// test tile; every request to another host is aborted by the fixtures (e2e/support/test.ts).
import { defineConfig, devices } from "@playwright/test";
import {
  API_PORT,
  apiEnv,
  BASE_URL,
  FAKE_GOOGLE_CLIENT_ID,
  FAKE_GOOGLE_PORT,
  FAKE_GOOGLE_URL,
  FAKE_PUSH_PORT,
  FAKE_PUSH_URL,
  FAKE_WAQI_PORT,
  FAKE_WAQI_TOKEN,
  FAKE_WAQI_URL,
  TEST_TILE_URL,
  WEB_PORT,
} from "./e2e/support/env.ts";

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    channel: "chrome",
    locale: "bs-BA",
    timezoneId: "Europe/Sarajevo",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: "chrome" } },
  ],
  webServer: [
    {
      // Local stand-in for Google sign-in (e2e/support/fake-google.mjs).
      command: "node e2e/support/fake-google.mjs",
      url: `${FAKE_GOOGLE_URL}/health`,
      env: { FAKE_GOOGLE_PORT: String(FAKE_GOOGLE_PORT), FAKE_GOOGLE_CLIENT_ID },
      reuseExistingServer: !process.env.CI,
      timeout: 15_000,
    },
    {
      // Local stand-in for the World Air Quality Index API (e2e/support/fake-waqi.mjs).
      command: "node e2e/support/fake-waqi.mjs",
      url: `${FAKE_WAQI_URL}/health`,
      env: { FAKE_WAQI_PORT: String(FAKE_WAQI_PORT), FAKE_WAQI_TOKEN },
      reuseExistingServer: !process.env.CI,
      timeout: 15_000,
    },
    {
      // Local stand-in for a browser push service (e2e/support/fake-push.mjs).
      command: "node e2e/support/fake-push.mjs",
      url: `${FAKE_PUSH_URL}/health`,
      env: { FAKE_PUSH_PORT: String(FAKE_PUSH_PORT) },
      reuseExistingServer: !process.env.CI,
      timeout: 15_000,
    },
    {
      command: "npx tsx src/server.ts",
      cwd: "apps/api",
      url: `http://localhost:${API_PORT}/api/health`,
      env: apiEnv(),
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      // A production build (service worker included), served by `vite preview` with /api proxied to the e2e API.
      // --bypass-lock: Vite 8 allows one preview per project; a developer's own preview may already run.
      command: "npm run build -w @mojgrad/web && npm run preview -w @mojgrad/web -- --bypass-lock",
      url: BASE_URL,
      env: {
        MG_PREVIEW_PORT: String(WEB_PORT),
        MG_API_PROXY_TARGET: `http://localhost:${API_PORT}`,
        VITE_MAP_TILE_URL: TEST_TILE_URL,
        VITE_MAP_TILE_ATTRIBUTION: "Testne pločice",
      },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
