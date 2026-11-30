import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/browser",
  workers: 1,
  timeout: 120000,
  reporter: "list",
  globalSetup: "./tests/browser/setup.mjs",
});
