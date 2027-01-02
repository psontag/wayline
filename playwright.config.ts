import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// Each worktree has its own port. A server that already runs is reused, and it
// must not be the one of another worktree.
const own =
  5200 +
  (createHash("sha256")
    .update(import.meta.dirname)
    .digest()
    .readUInt16BE() %
    1000);
const port = Number(process.env.E2E_PORT) || own;

// Claude's cloud container has its own browser and can't download another.
const container = "/opt/pw-browsers/chromium";
const executablePath =
  process.env.E2E_CHROMIUM || (existsSync(container) ? container : undefined);

// `pnpm e2e:safari` runs the phone layout in WebKit, the engine of Safari.
const safari = !!process.env.E2E_SAFARI;

// Browser tests on the mock data with fake providers and trips in browser
// storage, so they need no Worker and no network except the map style.
export default defineConfig({
  testDir: "apps/web/e2e",
  globalSetup: "./apps/web/e2e/global-setup.ts",
  outputDir: "apps/web/e2e/out/results",
  timeout: 60_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    locale: "en-GB",
    timezoneId: "Europe/Berlin",
    trace: "retain-on-failure",
    launchOptions: safari ? {} : { executablePath },
  },
  projects: safari
    ? [{ name: "safari", use: { ...devices["iPhone 15"] } }]
    : [
        {
          name: "desktop",
          use: {
            ...devices["Desktop Chrome"],
            viewport: { width: 1280, height: 800 },
          },
        },
        { name: "phone", use: { ...devices["Pixel 7"] } },
      ],
  webServer: {
    command: `pnpm --filter @wayline/web exec vite --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    env: {
      VITE_CACHE_DIR: "node_modules/.vite-e2e",
      // Set, so they win over apps/web/.env.local.
      VITE_DATA: "mock",
      VITE_ROUTING: "",
      VITE_TRIPS: "",
      VITE_WEATHER: "",
      VITE_TRAINS: "",
    },
  },
});
