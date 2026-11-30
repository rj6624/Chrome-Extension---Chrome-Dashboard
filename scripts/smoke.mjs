import path from "node:path";
import fs from "node:fs/promises";
import { openExtension } from "./browser.mjs";
const { ctx, page, id } = await openExtension(
  path.resolve("release/chrome-mv3"),
);
try {
  await page
    .getByRole("heading", { name: "Main", exact: true })
    .waitFor({ timeout: 15000 });
  await page.getByRole("heading", { name: "No bookmarks yet" }).waitFor();
  await fs.mkdir("docs/store", { recursive: true });
  await page.screenshot({ path: "docs/store/first-run.png" });
  console.log("Unpacked Chrome dashboard rendered", id);
  await page.goto("chrome://newtab");
  await page
    .getByRole("heading", { name: "Main", exact: true })
    .waitFor({ timeout: 10000 });
  console.log("Chrome New Tab override verified");
} finally {
  await ctx.close();
}
