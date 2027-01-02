import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["apps/web/bench/*.bench.ts"],
    testTimeout: 900_000,
  },
});
