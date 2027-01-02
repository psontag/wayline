// Builds the server, copies it to a fixed place and adds it to the Claude app
// on this Mac. Run it again to update. The route data stays in the main
// checkout, so worktrees can come and go.
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";

if (process.platform !== "darwin") {
  console.error("This only knows where the Claude app is on a Mac.");
  process.exit(1);
}
execFileSync(process.execPath, ["build.ts"], {
  cwd: import.meta.dirname,
  stdio: "inherit",
});

const support = join(homedir(), "Library/Application Support");
const target = join(support, "Wayline/claude");
mkdirSync(target, { recursive: true });
for (const file of ["server.js", "view.html"]) {
  copyFileSync(join(import.meta.dirname, "dist", file), join(target, file));
}

const main = dirname(
  execFileSync(
    "git",
    ["rev-parse", "--path-format=absolute", "--git-common-dir"],
    { cwd: import.meta.dirname, encoding: "utf8" },
  ).trim(),
);
const data = join(main, "apps/web/public/data");
if (!existsSync(join(data, "latest.json"))) {
  console.error(`No route data in ${data}. See docs/09-development.md.`);
  process.exit(1);
}

const path = join(support, "Claude/claude_desktop_config.json");
const config = existsSync(path)
  ? (JSON.parse(readFileSync(path, "utf8")) as {
      mcpServers?: Record<string, unknown>;
    })
  : {};
const entry = {
  command: process.execPath,
  args: [join(target, "server.js")],
  env: {
    WAYLINE_DATA: data,
    WAYLINE_URL:
      process.env.WAYLINE_URL ?? "https://wayline-api.psontag.workers.dev",
  },
};
if (!isDeepStrictEqual(config.mcpServers?.wayline, entry)) {
  config.mcpServers = { ...config.mcpServers, wayline: entry };
  mkdirSync(dirname(path), { recursive: true });
  // In two steps, so Claude never reads half a file.
  const text = `${JSON.stringify(config, null, 2)}\n`;
  writeFileSync(`${path}.new`, text, { mode: 0o600 });
  renameSync(`${path}.new`, path);
}
console.log(
  "Installed. In the Claude app: Developer > Reload MCP Configuration.",
);
