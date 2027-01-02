import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadData } from "./data";
import { Planning } from "./planning";
import { createServer } from "./server";

const data =
  process.env.WAYLINE_DATA ??
  fileURLToPath(new URL("../../web/public/data", import.meta.url));

await createServer(new Planning(() => loadData(data))).connect(
  new StdioServerTransport(),
);
