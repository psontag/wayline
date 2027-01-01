import { execSync } from "node:child_process";
import type { FullConfig } from "@playwright/test";

// Each Playwright version needs its own browser build. Does nothing when the
// build is there.
export default function setup(config: FullConfig) {
  if (config.projects[0]?.use.launchOptions?.executablePath) return;
  // No --with-deps: CI and macOS have the libraries. The rest are fonts from a
  // mirror that sometimes takes minutes.
  execSync("pnpm exec playwright install --only-shell chromium", {
    stdio: "inherit",
  });
}
