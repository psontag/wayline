// Builds dist/server.js and dist/view.html. The view is one file: Claude
// shows it in a sandbox that loads no other files of this server.
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { build, type Rolldown } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));
const common = { root, configFile: false, logLevel: "warn" } as const;

async function bundle(entry: string, define: Record<string, string> = {}) {
  const result = (await build({
    ...common,
    plugins: [tailwindcss()],
    define,
    build: {
      write: false,
      cssCodeSplit: false,
      assetsInlineLimit: Infinity,
      rolldownOptions: {
        input: fileURLToPath(import.meta.resolve(entry)),
        output: { format: "es", codeSplitting: false },
      },
    },
  })) as Rolldown.RolldownOutput;
  const files = result.output;
  return {
    js: files.flatMap((f) => (f.type === "chunk" ? [f.code] : [])).join("\n"),
    css: files
      .flatMap((f) =>
        f.type === "asset" && f.fileName.endsWith(".css") ? [f.source] : [],
      )
      .join("\n"),
  };
}

const worker = await bundle("maplibre-gl/dist/maplibre-gl-worker.mjs");
const view = await bundle("./src/view/main.ts", {
  __MAP_WORKER__: JSON.stringify(worker.js),
});
const script = view.js.replaceAll("</script", "<\\/script");
await mkdir(`${root}dist`, { recursive: true });
await writeFile(
  `${root}dist/view.html`,
  `<!doctype html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${view.css}</style></head>
<body><main id="trip"></main><script type="module">${script}</script></body>
</html>
`,
);

await build({
  ...common,
  ssr: { noExternal: true },
  build: {
    ssr: "src/main.ts",
    outDir: "dist",
    emptyOutDir: false,
    rolldownOptions: { output: { entryFileNames: "server.js" } },
  },
});
