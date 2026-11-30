import { test, expect } from "@playwright/test";
import path from "node:path";
import fs from "node:fs/promises";
import { openExtension } from "../../scripts/browser.mjs";
import { signedTrial, importFixture } from "../../scripts/dev-profile.mjs";
const extension = path.resolve("release/chrome-dev");
test("stale form preserves the second edit and replace creates a downloadable recovery snapshot", async () => {
  const { ctx, page } = await openExtension(extension);
  try {
    await signedTrial(page);
    await importFixture(page, 100);
    const second = await ctx.newPage();
    await second.goto("chrome://newtab");
    for (const tab of [page, second]) {
      await tab
        .getByRole("button", {
          name: "Actions for Research notes 1",
          exact: true,
        })
        .click();
      await tab
        .getByRole("button", { name: "Edit bookmark", exact: true })
        .click();
    }
    await page.getByLabel("Title", { exact: true }).fill("First edit");
    await page
      .getByRole("button", { name: "Save bookmark", exact: true })
      .click();
    await second.getByLabel("Title", { exact: true }).fill("Competing draft");
    await second
      .getByRole("button", { name: "Save bookmark", exact: true })
      .click();
    await expect(second.getByRole("alert")).toContainText(
      "changed in another tab",
    );
    await expect(second.getByLabel("Title", { exact: true })).toHaveValue(
      "Competing draft",
    );
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export JSON backup" }).click();
    const data = JSON.parse(
      await fs.readFile(await (await download).path(), "utf8"),
    );
    data.bookmarks = [];
    await page.getByRole("button", { name: "Workspace menu" }).click();
    await page.getByRole("button", { name: /^Inbox/ }).click();
    await page.getByRole("button", { name: "Import", exact: true }).click();
    const d = page.getByRole("dialog");
    await d
      .locator("input[type=file]")
      .setInputFiles({
        name: "empty.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(data)),
      });
    await d.getByLabel("Restore mode").selectOption("replace");
    await expect(
      d.getByRole("button", { name: "Confirm import" }),
    ).toBeDisabled();
    await d.getByRole("checkbox").check();
    await d.getByRole("button", { name: "Confirm import" }).click();
    await expect(
      page.getByRole("heading", { name: "No bookmarks yet" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const snapshot = page.waitForEvent("download");
    await page
      .getByRole("button", { name: /Download snapshot/ })
      .first()
      .click();
    const old = JSON.parse(
      await fs.readFile(await (await snapshot).path(), "utf8"),
    );
    expect(old.bookmarks).toHaveLength(100);
    expect(old.bookmarks.some((x) => x.title === "First edit")).toBe(true);
  } finally {
    await ctx.close();
  }
});
test("unsafe imported links remain inert and exportable, and project launch requires a count confirmation", async () => {
  const { ctx, page } = await openExtension(extension);
  try {
    await signedTrial(page);
    await importFixture(page, 100);
    await page.getByRole("button", { name: "Board actions for Inbox" }).click();
    await page.getByRole("button", { name: "Open board links" }).click();
    let dlg = page.getByRole("dialog");
    await expect(dlg.getByText("Open 100 links in new tabs?")).toBeVisible();
    const before = ctx.pages().length;
    await dlg.getByRole("button", { name: "Open 100 tabs" }).click();
    expect(ctx.pages().length).toBe(before);
    await dlg.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Workspace menu" }).click();
    await page.getByRole("button", { name: "Import bookmarks from file or Chrome", exact: true }).click();
    dlg = page.getByRole("dialog");
    await dlg
      .locator("input[type=file]")
      .setInputFiles({
        name: "links.html",
        mimeType: "text/html",
        buffer: Buffer.from(
          '<DL><DT><A HREF="about:blank">Internal documentation</A><DT><A HREF="https://example.org/page">Example page</A></DL>',
        ),
      });
    await expect(dlg).toContainText("1 unsupported");
    await dlg.getByRole("button", { name: "Confirm import" }).click();
    await expect(dlg).toHaveCount(0);
    await page.keyboard.press("Control+k");
    await page
      .getByRole("textbox", { name: "Search bookmarks" })
      .fill("Internal documentation");
    await expect(
      page.getByText("Internal documentation", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Internal documentation" }),
    ).toHaveCount(0);
  } finally {
    await ctx.close();
  }
});
