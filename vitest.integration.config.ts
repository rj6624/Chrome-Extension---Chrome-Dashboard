import { aliases } from "./packages/tooling/aliases.mjs";
import { defineConfig } from "vitest/config";
export default defineConfig({
  resolve: { alias: aliases },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    globalSetup: ["./tests/integration/database.mjs"],
    environment: "node",
    fileParallelism: false,
    testTimeout: 15000,
    hookTimeout: 30000,
  },
});
