import { aliases } from "./packages/tooling/aliases.mjs";
import { defineConfig } from "vitest/config";
export default defineConfig({
  resolve: { alias: aliases },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/unit/**/*.test.tsx"],
    environment: "node",
    pool: "forks",
    maxWorkers: 2,
  },
});
