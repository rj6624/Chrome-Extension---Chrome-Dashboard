import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import setup from "../tests/browser/setup.mjs";
import { openExtension } from "./browser.mjs";
import { signedTrial, importFixture } from "./dev-profile.mjs";
const samples = { cold: [], warm: [], indexReady: [], search: [] };
const ext = path.resolve("release/chrome-dev"),
  profile = await fs.mkdtemp(path.join(os.tmpdir(), "bookmark-benchmark-"));
await setup();
let b = await openExtension(ext, profile);
try {
  await signedTrial(b.page);
  await importFixture(b.page, 10000);
  await b.page.locator(".card-link").first().waitFor();
  const ready = async (page) => {
    await page.waitForFunction(
      () => performance.getEntriesByName("workspace-content-ready").length > 0,
    );
    return page.evaluate(
      () =>
        performance.getEntriesByName("workspace-content-ready").at(-1)
          .startTime,
    );
  };
  for (let i = 0; i < 5; i++) {
    await b.ctx.close();
    b = await openExtension(ext, profile);
    samples.cold.push(await ready(b.page));
    await b.page.waitForFunction(
      () => performance.getEntriesByName("workspace-index-ready").length > 0,
    );
    samples.indexReady.push(
      await b.page.evaluate(
        () =>
          performance.getEntriesByName("workspace-index-ready").at(-1)
            .startTime,
      ),
    );
  }
  for (let i = 0; i < 15; i++) {
    await b.page.reload();
    samples.warm.push(await ready(b.page));
  }
  await b.page.waitForFunction(
    () => performance.getEntriesByName("workspace-index-ready").length > 0,
  );
  await b.page.keyboard.press("Control+k");
  for (let i = 0; i < 25; i++) {
    const title = "Research notes " + (1 + 8 * i);
    await b.page.getByRole("textbox", { name: "Search bookmarks" }).fill(title);
    await b.page.waitForFunction(
      (title) => document.querySelector(".card-link")?.textContent === title,
      title,
    );
    samples.search.push(
      await b.page.evaluate(
        () =>
          performance.getEntriesByName("workspace-search-render").at(-1)
            .duration,
      ),
    );
  }
  const summarize = (a) => {
    const s = [...a].sort((x, y) => x - y);
    return {
      n: s.length,
      p50_ms: +s[Math.ceil(s.length * 0.5) - 1].toFixed(1),
      p95_ms: +s[Math.ceil(s.length * 0.95) - 1].toFixed(1),
    };
  };
  const result = {
    utc: new Date().toISOString(),
    browser: b.ctx.browser().version(),
    cpu: os.cpus()[0].model,
    memoryGiB: Math.round(os.totalmem() / 1024 ** 3),
    os: os.type() + " " + os.release(),
    headless: true,
    bookmarks: 10000,
    conditions:
      "Synthetic indexed local data. Browser-process cold with OS caches available, warm reload in the same process. Content ready measures the first committed bookmark list. Search measures input change through the committed ranked result, after indexing.",
    results: Object.fromEntries(
      Object.entries(samples).map(([k, v]) => [k, summarize(v)]),
    ),
  };
  await fs.writeFile("docs/benchmark.json", JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally {
  await b.ctx.close();
}
