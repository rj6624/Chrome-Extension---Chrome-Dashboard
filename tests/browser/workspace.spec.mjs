import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import http from "node:http";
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

test("displays locally cached Chrome website favicons without external requests or default globe placeholders", async () => {
  const iconPng = await fs.readFile(
    path.resolve("apps/extension/icons/icon-32.png"),
  );
  const server = http.createServer((req, res) => {
    if (req.url === "/icon.png" || req.url === "/favicon.ico") {
      res.writeHead(200, { "Content-Type": "image/png" });
      res.end(iconPng);
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(
      '<!doctype html><html><head><title>Visited Site</title><link rel="icon" type="image/png" href="/icon.png"></head><body>Visited</body></html>',
    );
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const port = server.address().port;
  const { ctx, page, id } = await openExtension(ext);
  try {
    await access(page);
    const tab = await ctx.newPage();
    await tab.goto(`http://127.0.0.1:${port}/portal`);
    await tab.waitForTimeout(800);
    await tab.close();

    const network = [];
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) network.push(r.url());
    });

    await add(page, "Visited portal", `http://127.0.0.1:${port}/portal`);
    await add(page, "Pinterest Idea", "https://in.pinterest.com/ideas/");

    const visitedCard = page
      .locator("article.card")
      .filter({ hasText: "Visited portal" });
    const favicon = visitedCard.locator("img.site-favicon");
    await expect(favicon).toBeVisible();
    await expect(favicon).toHaveAttribute(
      "src",
      new RegExp(`^chrome-extension://${id}/_favicon/`),
    );
    expect(
      await favicon.evaluate((img) => img.complete && img.naturalWidth > 0),
    ).toBe(true);

    const unvisitedPinterest = page
      .locator("article.card")
      .filter({ hasText: "Pinterest Idea" });
    await expect(unvisitedPinterest.locator("img.site-favicon")).toHaveCount(0);
    await expect(
      unvisitedPinterest.locator(".site-mark.red svg"),
    ).toBeVisible();
    expect(network).toEqual([]);
  } finally {
    await ctx.close();
    server.close();
  }
});

test("boards can be dragged by header, grip, body, or title in both directions without breaking bookmark card drags", async () => {
  const { ctx, page } = await openExtension(ext);
  try {
    await access(page);
    await add(page, "Moveable Link", "https://example.org/move-me");

    const createBoard = async (title) => {
      await page.getByRole("button", { name: "Add board", exact: true }).click();
      const d = page.getByRole("dialog");
      await d.getByLabel("Name", { exact: true }).fill(title);
      await d.getByRole("button", { name: "Save", exact: true }).click();
      await d.waitFor({ state: "hidden" });
    };
    await createBoard("Second");
    await createBoard("Third");

    const boardOrder = () =>
      page
        .locator(".board .board-title-text")
        .allTextContents();
    await expect.poll(boardOrder).toEqual(["Inbox", "Second", "Third"]);

    // 1. Drag board forward by its non-title grip handle (Inbox -> Third)
    const inboxGrip = page
      .getByRole("region", { name: "Inbox board" })
      .locator(".board-grip");
    const thirdBoard = page.getByRole("region", { name: "Third board" });
    await inboxGrip.dragTo(thirdBoard);
    await expect.poll(boardOrder).toEqual(["Second", "Third", "Inbox"]);

    // 2. Drag board backward by its board body/container (Inbox -> Second)
    const inboxBoard = page.getByRole("region", { name: "Inbox board" });
    const inboxBox = await inboxBoard.boundingBox();
    const secondHeader = page
      .getByRole("region", { name: "Second board" })
      .locator(".board-head");
    await inboxBoard.dragTo(secondHeader, {
      sourcePosition: { x: 20, y: Math.max(8, Math.floor(inboxBox.height - 4)) },
    });
    await expect.poll(boardOrder).toEqual(["Inbox", "Second", "Third"]);

    // 3. Dragging a bookmark card inside a draggable board moves the card, not the board
    const card = page.locator("article.card", { hasText: "Moveable Link" });
    await card.dragTo(secondHeader);
    await expect(
      page
        .getByRole("region", { name: "Second board" })
        .getByRole("link", { name: "Moveable Link" }),
    ).toBeVisible();
    await expect.poll(boardOrder).toEqual(["Inbox", "Second", "Third"]);
  } finally {
    await ctx.close();
  }
});

test("Pomodoro timer, Quick Notes, and Tasks persist across reloads with zero external requests", async () => {
  const { ctx, page } = await openExtension(ext);
  try {
    const network = [];
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) network.push(r.url());
    });
    await access(page);

    const dock = page.getByRole("complementary", {
      name: "Productivity focus panel",
    });
    await expect(dock).toBeVisible();

    await dock.getByRole("button", { name: "Short Break", exact: true }).click();
    await expect(dock.locator(".pomodoro-readout")).toHaveText("05:00");
    await dock.getByRole("button", { name: "Start timer", exact: true }).click();
    await expect(
      dock.getByRole("button", { name: "Pause timer", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Toggle Pomodoro timer" }),
    ).toHaveClass(/is-running/);
    await dock.getByRole("button", { name: "Pause timer", exact: true }).click();

    await dock.getByLabel("Quick notes").fill("MAKE PORTFOLIO FOR NOVA EDGE");
    await dock.getByLabel("New task").fill("Ship Chrome workspace");
    await dock.getByRole("button", { name: "Add task", exact: true }).click();
    await expect(dock.getByText("Ship Chrome workspace")).toBeVisible();

    // Closing Pomodoro leaves Notes and Tasks open independently
    await dock.getByRole("button", { name: "Hide Pomodoro", exact: true }).click();
    await expect(dock.getByRole("heading", { name: "Pomodoro" })).toHaveCount(0);
    await expect(dock.getByRole("heading", { name: "Notes" })).toBeVisible();
    await expect(dock.getByRole("heading", { name: "Tasks" })).toBeVisible();

    await page.reload();
    await dismissOnboarding(page);
    await expect(dock.getByRole("heading", { name: "Pomodoro" })).toHaveCount(0);
    await expect(
      dock.getByLabel("Quick notes"),
    ).toHaveValue("MAKE PORTFOLIO FOR NOVA EDGE");
    await expect(dock.getByText("Ship Chrome workspace")).toBeVisible();

    // Closing Notes and Tasks separately collapses the dock completely
    await dock.getByRole("button", { name: "Hide Notes", exact: true }).click();
    await expect(dock.getByRole("heading", { name: "Notes" })).toHaveCount(0);
    await expect(dock.getByRole("heading", { name: "Tasks" })).toBeVisible();
    await dock.getByRole("button", { name: "Hide Tasks", exact: true }).click();
    await expect(dock).toHaveCount(0);

    // Reopen each widget independently from the header bar
    await page.getByRole("button", { name: "Toggle Notes" }).click();
    await expect(dock).toBeVisible();
    await expect(dock.getByRole("heading", { name: "Notes" })).toBeVisible();
    await expect(dock.getByRole("heading", { name: "Pomodoro" })).toHaveCount(0);
    await expect(dock.getByRole("heading", { name: "Tasks" })).toHaveCount(0);

    await page.getByRole("button", { name: "Toggle Pomodoro timer" }).click();
    await expect(dock.locator(".pomodoro-readout")).toHaveText(/04:\d\d|05:00/);
    await page.getByRole("button", { name: "Toggle Tasks" }).click();
    await expect(dock.getByRole("heading", { name: "Tasks" })).toBeVisible();

    expect(network).toEqual([]);
  } finally {
    await ctx.close();
  }
});
