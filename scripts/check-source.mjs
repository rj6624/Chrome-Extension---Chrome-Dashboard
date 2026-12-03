import fs from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
export async function audit(dir = "release/chrome-mv3") {
  const m = JSON.parse(
    await fs.readFile(path.join(dir, "manifest.json"), "utf8"),
  );
  assert.equal(m.manifest_version, 3);
  assert.equal(m.chrome_url_overrides.newtab, "newtab.html");
  assert.deepEqual([...m.permissions].sort(), [
    "activeTab",
    "alarms",
    "contextMenus",
    "favicon",
    "identity",
    "storage",
  ]);
  assert.deepEqual([...m.optional_permissions].sort(), ["bookmarks", "tabs"]);
  assert.equal(m.host_permissions.length, 1);
  assert.match(m.host_permissions[0], /^https:\/\/[^*/]+\/\*$/);
  assert(!m.content_scripts && !m.externally_connectable);
  assert(!JSON.stringify(m).includes("unsafe-eval"));
  for (const file of (await fs.readdir(dir, { recursive: true })).filter(
    (x) => x.endsWith(".js") || x.endsWith(".html"),
  )) {
    const code = await fs.readFile(path.join(dir, file), "utf8");
    assert(
      !/RAZORPAY_KEY_SECRET|MONGODB_URI|LICENSE_SIGNING_PRIVATE_KEY|-----BEGIN PRIVATE KEY-----|rzp_live_|<script[^>]+src=["']https?:|\beval\s*\(/.test(
        code,
      ),
      file + " contains disallowed code or configuration",
    );
  }
  console.log("Manifest and packaged code checks passed.");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await audit(process.argv[2]);
