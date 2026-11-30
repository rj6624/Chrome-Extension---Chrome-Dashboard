import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { openExtension } from "../../scripts/browser.mjs";
import { signedTrial } from "../../scripts/dev-profile.mjs";

test("native Chrome events refresh the view, and deleting an imported copy preserves the original", async () => {
  // This fixture exercises the granted state against Chrome's actual bookmark service.
  // The grant, denial and revocation prompts in the shipped optional permission UI are manual release checks.
  const ext = await fs.mkdtemp(path.join(os.tmpdir(), "workspace-granted-"));
  await fs.cp(path.resolve("release/chrome-dev"), ext, { recursive: true });
  const file = path.join(ext, "manifest.json");
  const manifest = JSON.parse(await fs.readFile(file, "utf8"));
  manifest.optional_permissions = manifest.optional_permissions.filter(
    (p) => p !== "bookmarks",
  );
  manifest.permissions.push("bookmarks");
  await fs.writeFile(file, JSON.stringify(manifest));
  const { ctx, page } = await openExtension(ext);
  try {
    await signedTrial(page);
    const { folder, bookmark } = await page.evaluate(async () => {
      const tree = await chrome.bookmarks.getTree();
      const folder = await chrome.bookmarks.create({
        parentId: tree[0].children[0].id,
        title: "Fixture folder",
      });
      const bookmark = await chrome.bookmarks.create({
        parentId: folder.id,
        title: "Native reference",
        url: "https://example.org/native",
      });
      return { folder: folder.id, bookmark: bookmark.id };
    });
    await page.getByRole("button", { name: "Workspace menu" }).click();
    await page
      .getByRole("button", { name: "Chrome bookmarks", exact: true })
      .click();
    await expect(
      page.getByRole("link", { name: "Native reference", exact: true }),
    ).toBeVisible();
    await page.evaluate(
      (id) =>
        chrome.bookmarks.update(id, { title: "Renamed native reference" }),
      bookmark,
    );
    await expect(
      page.getByRole("link", { name: "Renamed native reference" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Import", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Source", { exact: true }).selectOption("chrome");
    await dialog.getByLabel("Folder", { exact: true }).selectOption(folder);
    await expect(dialog).toContainText("1 entry in preview");
    await dialog.getByRole("button", { name: "Confirm import" }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole("button", { name: "Workspace menu" }).click();
    await page.getByRole("button", { name: /^Inbox/ }).click();
    await page
      .getByRole("button", { name: "Actions for Renamed native reference" })
      .click();
    await page
      .getByRole("button", { name: "Move to Trash", exact: true })
      .click();
    await expect(
      page.getByRole("link", { name: "Renamed native reference" }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        async (id) => (await chrome.bookmarks.get(id))[0].title,
        bookmark,
      ),
    ).toBe("Renamed native reference");
  } finally {
    await ctx.close();
  }
});
