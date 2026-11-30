import fs from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import os from "node:os";
import { zipSync, unzipSync } from "fflate";
import { audit } from "./check-source.mjs";

const root = process.cwd();
const release = path.join(root, "release");
const entries = {};
const inputs = [
  "README.md",
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "tsconfig.json",
  "vitest.config.ts",
  "vitest.integration.config.ts",
  "playwright.config.ts",
  ".env.example",
  ".npmrc",
  ".gitignore",
  ".prettierignore",
  ".github",
  "apps",
  "packages",
  "scripts",
  "tests",
  "docs",
  "release/chrome-mv3",
  "release/bookmark-workspace-0.1.0.zip",
  "release/build.json",
];
const excluded = new Set([
  "node_modules",
  ".next",
  ".private",
  ".wxt",
  ".output",
  ".git",
  "test-results",
]);
async function collect(rel) {
  const name = path.posix.basename(rel);
  if (
    excluded.has(name) ||
    (name.startsWith(".env") && name !== ".env.example") ||
    name.endsWith(".tsbuildinfo")
  )
    return;
  const file = path.join(root, rel),
    info = await fs.lstat(file);
  if (info.isSymbolicLink())
    throw Error("Unexpected symbolic link in source kit: " + rel);
  if (info.isDirectory()) {
    for (const child of (await fs.readdir(file)).sort())
      await collect(rel + "/" + child);
  } else if (info.isFile()) {
    entries[rel] = new Uint8Array(await fs.readFile(file));
  }
}
await audit(path.join(release, "chrome-mv3"));
for (const input of inputs) await collect(input);
const zipKey = "release/bookmark-workspace-0.1.0.zip";
const nested = unzipSync(entries[zipKey]);
const meta = JSON.parse(Buffer.from(entries["release/build.json"]).toString());
assert.equal(
  createHash("sha256").update(entries[zipKey]).digest("hex"),
  meta.sha256,
);
for (const [name, bytes] of Object.entries(nested))
  assert.deepEqual(entries["release/chrome-mv3/" + name], bytes, name);
assert.equal(
  Object.keys(nested).length,
  Object.keys(entries).filter((k) => k.startsWith("release/chrome-mv3/"))
    .length,
);
// Give the founder a cloneable source history without changing any parent repository.
const snapshot = await fs.mkdtemp(path.join(os.tmpdir(), "bookmark-source-"));
const repo = path.join(snapshot, "source");
await fs.mkdir(repo);
for (const [name, bytes] of Object.entries(entries)) {
  if (name.startsWith("release/")) continue;
  const file = path.join(repo, name);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, bytes);
}
const git = (...args) =>
  execFileSync("git", ["-C", repo, ...args], {
    stdio: ["ignore", "pipe", "pipe"],
  })
    .toString()
    .trim();
git("init", "-b", "main");
git("add", "--", ".");
git(
  "-c",
  "user.name=Bookmark Workspace Build",
  "-c",
  "user.email=build@localhost.invalid",
  "-c",
  "commit.gpgSign=false",
  "commit",
  "-m",
  "Build Bookmark Workspace review candidate",
);
git("ls-files", "--error-unmatch", "pnpm-lock.yaml");
const history = path.join(snapshot, "source-history.bundle");
git("bundle", "create", history, "--all");
git("bundle", "verify", history);
entries["source-history.bundle"] = new Uint8Array(await fs.readFile(history));
const output = path.join(release, "bookmark-workspace-review.zip");
await fs.writeFile(output, zipSync(entries, { level: 6 }));
const checked = unzipSync(new Uint8Array(await fs.readFile(output)));
assert.deepEqual(Object.keys(checked).sort(), Object.keys(entries).sort());
for (const [name, bytes] of Object.entries(entries))
  assert.deepEqual(checked[name], bytes, name);
console.log("Verified " + Object.keys(entries).length + " files in " + output);
