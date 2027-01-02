import { execSync } from "node:child_process";
import type { FullConfig } from "@playwright/test";

export default function setup(config: FullConfig) {
  // claude-view.spec.ts opens the built view of the chat.
  execSync("pnpm --filter @wayline/mcp build", { stdio: "inherit" });

  // Each Playwright version needs its own browser build. Does nothing when the
  // build is there.
  const use = config.projects[0]?.use;
  if (use?.launchOptions?.executablePath) return;
  const browser =
    use?.defaultBrowserType === "webkit" ? "webkit" : "--only-shell chromium";
  // No --with-deps: CI and macOS have the libraries. The rest are fonts from a
  // mirror that sometimes takes minutes.
  execSync(`pnpm exec playwright install ${browser}`, { stdio: "inherit" });
}
