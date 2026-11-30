import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import {
  signedTrial as access,
  importFixture as importJSON,
  dismissOnboarding,
} from "../../scripts/dev-profile.mjs";
import { openExtension } from "../../scripts/browser.mjs";
import { fixture } from "../../scripts/fixtures.mjs";
const ext = path.resolve("release/chrome-dev");
async function add(page, title, url) {
  await page.getByRole("button", { name: "Add bookmark", exact: true }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Title", { exact: true }).fill(title);
  await form.getByLabel("URL", { exact: true }).fill(url);
  await form
    .getByRole("button", { name: "Save bookmark", exact: true })
    .click();
  return form;
}
test("actual New Tab, write gate, persisted bookmarks, cross-tab refresh and recovery export", async () => {
  const profile = await fs.mkdtemp(
    path.join(os.tmpdir(), "workspace-restart-"),
  );
  let b = await openExtension(ext, profile);
  try {
    let p = b.page;
    await dismissOnboarding(p);
    await expect(
      p.getByRole("heading", { name: "Main", exact: true }),
    ).toBeVisible();
    const pricingDisabled = await p
      .getByRole("button", { name: "Pricing · Coming soon", exact: true })
      .isVisible();
    if (!pricingDisabled) {
      await add(p, "Recovery test", "https://example.org/test");
      await expect(p.getByRole("alert")).toContainText("Editing requires");
      await p.getByRole("button", { name: "Close", exact: true }).click();
    }
    await access(p);
    await expect(
      p.getByRole("button", { name: "Activate workspace" }),
    ).toHaveCount(0);
    await add(p, "Research index", "https://example.org/research");
    await expect(p.getByRole("link", { name: "Research index" })).toBeVisible();
    const second = await b.ctx.newPage();
    await second.goto("chrome://newtab");
    await expect(
      second.getByRole("link", { name: "Research index" }),
    ).toBeVisible();
    await p.getByRole("button", { name: "Actions for Research index" }).click();
    await p.getByRole("button", { name: "Move to Trash", exact: true }).click();
    await expect(
      second.getByRole("link", { name: "Research index" }),
    ).toHaveCount(0);
    await p.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(
      second.getByRole("link", { name: "Research index" }),
    ).toBeVisible();
    await b.ctx.close();
    b = await openExtension(ext, profile);
    p = b.page;
    await dismissOnboarding(p);
    await expect(p.getByRole("link", { name: "Research index" })).toBeVisible();
    await access(p, -120);
    if (!pricingDisabled) {
      const form = await add(p, "Expired save", "https://example.org/expired");
      await expect(form.getByRole("alert")).toContainText("Editing requires");
      await form.getByRole("button", { name: "Close", exact: true }).click();
    }
    await p.getByRole("button", { name: "Settings", exact: true }).click();
    const d = p.waitForEvent("download");
    await p.getByRole("button", { name: "Export JSON backup" }).click();
    const file = await d;
    const backup = JSON.parse(await fs.readFile(await file.path(), "utf8"));
    expect(backup.bookmarks.map((b) => b.title)).toEqual(["Research index"]);
    expect(backup).not.toHaveProperty("token");
  } finally {
    await b.ctx.close();
  }
});
test("real import, search, UI preferences, keyboard access and local network privacy", async () => {
  const { ctx, page } = await openExtension(ext);
  try {
    await access(page);
    const network = [];
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) network.push(r.url());
    });
    await importJSON(page, 100);
    await page.keyboard.press("Control+k");
    await expect(
      page.getByRole("textbox", { name: "Search bookmarks" }),
    ).toBeFocused();
    await page
      .getByRole("textbox", { name: "Search bookmarks" })
      .fill("Reading list 3");
    await expect(page.locator(".card-link").first()).toHaveText(
      "Reading list 3",
    );
    await page.getByRole("textbox", { name: "Search bookmarks" }).fill("");
    await page.getByRole("button", { name: "List view", exact: true }).click();
    await expect(page.locator(".cards.list")).toBeVisible();
    await page.getByRole("button", { name: "Grid view", exact: true }).click();
    await expect(page.locator(".cards.grid")).toBeVisible();
    await page
      .getByRole("button", { name: "Dismiss message" })
      .click()
      .catch(() => {});
    await fs.mkdir("docs/store", { recursive: true });
    await page.screenshot({ path: "docs/store/workspace.png" });
    await page.setViewportSize({ width: 440, height: 760 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(network).toEqual([]);
  } finally {
    await ctx.close();
  }
});
test("upgrade preserves a previous-schema bookmark", async () => {
  const { ctx, page, id } = await openExtension(ext);
  try {
    const data = fixture(1);
    await page.goto("about:blank");
    const sw = ctx.serviceWorkers().find((w) => w.url().includes(id));
    await sw.evaluate(async (data) => {
      const op = indexedDB.deleteDatabase("bookmark-workspace");
      await new Promise((ok, no) => {
        op.onsuccess = ok;
        op.onerror = no;
      });
      const r = indexedDB.open("bookmark-workspace", 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        for (const s of ["spaces", "boards", "bookmarks", "preferences"]) {
          const st = db.createObjectStore(s, { keyPath: "id" });
          if (s !== "preferences")
            for (const v of data[s]) {
              if (s === "bookmarks") {
                delete v.revision;
                delete v.source;
              }
              st.put(v);
            }
        }
      };
      await new Promise((ok, no) => {
        r.onsuccess = () => {
          r.result.close();
          ok();
        };
        r.onerror = no;
      });
    }, data);
    await page.goto("chrome://newtab");
    await expect(
      page.getByRole("link", { name: data.bookmarks[0].title }),
    ).toBeVisible();
  } finally {
    await ctx.close();
  }
});
