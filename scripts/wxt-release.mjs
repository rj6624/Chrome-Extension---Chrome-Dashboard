import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { zipSync } from "fflate";
import { audit } from "./check-source.mjs";
import { notices } from "./notices.mjs";
const root = process.cwd(),
  dir = path.join(root, "apps/extension/framework"),
  dep = path.join(dir, "node_modules/wxt/package.json");
if (!process.env.WORKSPACE_PUBLIC_CONFIG)
  throw Error(
    "Set WORKSPACE_PUBLIC_CONFIG to the production public configuration file.",
  );
const conf = path.resolve(process.env.WORKSPACE_PUBLIC_CONFIG);
const env = { ...process.env, WORKSPACE_PUBLIC_CONFIG: conf };
let info;
try {
  info = JSON.parse(await fs.readFile(dep, "utf8"));
} catch {
  throw Error("Install the release toolchain with pnpm setup:framework first.");
}
execFileSync(process.execPath, ["scripts/extension.mjs", "--stage"], {
  env,
  stdio: "inherit",
});
const cli = path.resolve(
  path.dirname(dep),
  typeof info.bin === "string" ? info.bin : info.bin.wxt,
);
execFileSync(process.execPath, [cli, "build", "-b", "chrome"], {
  cwd: dir,
  env,
  stdio: "inherit",
});
const output = path.join(dir, ".output/chrome-mv3");
await notices(
  output,
  dir,
  [
    "dexie",
    "minisearch",
    "@dnd-kit/core",
    "@dnd-kit/utilities",
    "@dnd-kit/accessibility",
  ],
  true,
);
await audit(output);
const manifest = JSON.parse(
  await fs.readFile(path.join(output, "manifest.json"), "utf8"),
);
const files = {};
for (const f of await fs.readdir(output, { recursive: true })) {
  const p = path.join(output, f);
  if ((await fs.stat(p)).isFile())
    files[f.replaceAll("\\", "/")] = new Uint8Array(await fs.readFile(p));
}
const bytes = zipSync(files, { level: 6 }),
  sha = createHash("sha256").update(bytes).digest("hex"),
  dest = path.join(
    root,
    "release",
    "production-" + manifest.version + "-" + sha.slice(0, 12),
  );
await fs.mkdir(dest, { recursive: true });
await fs.cp(output, path.join(dest, "chrome-mv3"), { recursive: true });
await fs.writeFile(path.join(dest, "bookmark-workspace.zip"), bytes);
await fs.writeFile(
  path.join(dest, "build.json"),
  JSON.stringify(
    {
      version: manifest.version,
      sha256: sha,
      framework: "WXT",
      createdAt: new Date().toISOString(),
    },
    null,
    2,
  ),
);
console.log("Release candidate", dest);
