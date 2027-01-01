import { execSync } from "node:child_process";
import type { FullConfig } from "@playwright/test";

// Each Playwright version needs its own browser build. Does nothing when the
// build is there.
export default function setup(config: FullConfig) {
  const use = config.projects[0]?.use;
  if (use?.launchOptions?.executablePath) return;
  const browser =
    use?.defaultBrowserType === "webkit" ? "webkit" : "--only-shell chromium";
  // No --with-deps: CI and macOS have the libraries. The rest are fonts from a
  // mirror that sometimes takes minutes.
  execSync(`pnpm exec playwright install ${browser}`, { stdio: "inherit" });
}
