import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
export async function openExtension(ext, profile, options = {}) {
  let executable = process.env.CHROME_EXECUTABLE;
  if (!executable && process.platform === "win32") {
    const installed = path.join(
      process.env.ProgramFiles ?? "C:/Program Files",
      "Google/Chrome/Application/chrome.exe",
    );
    try {
      await fs.access(installed);
      executable = installed;
    } catch {}
  }
  const ctx = await chromium.launchPersistentContext(
    profile || (await fs.mkdtemp(path.join(os.tmpdir(), "bookmark-profile-"))),
    {
      channel: executable ? undefined : "chromium",
      executablePath: executable,
      headless: true,
      viewport: { width: 1280, height: 800 },
      ignoreDefaultArgs: ["--disable-extensions"],
      args: [
        "--enable-unsafe-extension-debugging",
        ...(!executable
          ? ["--disable-extensions-except=" + ext, "--load-extension=" + ext]
          : []),
      ],
      ...options,
    },
  );
  try {
    const page = ctx.pages()[0] ?? (await ctx.newPage());
    const cdp = await ctx.browser().newBrowserCDPSession();
    await page.goto("chrome://extensions");
    const dev = page.locator("#devMode");
    if (
      (await dev.count()) &&
      !(await dev.evaluate((el) => el.hasAttribute("checked")))
    )
      await dev.click();
    let id = ctx
      .serviceWorkers()
      .find((w) => w.url().startsWith("chrome-extension://"))
      ?.url()
      .split("/")[2];
    if (!id) {
      const existing = await cdp
        .send("Extensions.getExtensions")
        .catch(() => ({ extensions: [] }));
      id = existing.extensions.find((e) => e.path === ext)?.id;
      if (!id) {
        const r = await cdp.send("Extensions.loadUnpacked", { path: ext });
        id = r.id;
      }
    }
    await page.goto("chrome://newtab");
    await page.waitForURL("chrome-extension://" + id + "/newtab.html");
    return { ctx, page, id, cdp };
  } catch (e) {
    await ctx.close();
    throw e;
  }
}
