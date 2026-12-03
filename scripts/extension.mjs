import fs from "node:fs/promises";
import { notices } from "./notices.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { build, context } from "esbuild";
import { zipSync } from "fflate";
import postcss from "postcss";
import tailwind from "tailwindcss";
const root = fileURLToPath(new URL("../", import.meta.url));
const resolveExt = createRequire(
  path.join(root, "apps/extension/package.json"),
);
const dev = process.argv.includes("--dev") || process.argv.includes("--watch");
const stage = process.argv.includes("--stage");
const conf = process.env.WORKSPACE_PUBLIC_CONFIG;
const config = conf
  ? JSON.parse(await fs.readFile(conf, "utf8"))
  : {
      origin: "https://bookmark-workspace.invalid",
      issuer: "bookmark-workspace",
      audience: "bookmark-workspace-extension",
      keys: {},
    };
const u = new URL(config.origin);
if (
  u.origin !== config.origin ||
  (!dev && u.protocol !== "https:") ||
  (dev &&
    u.protocol === "http:" &&
    u.hostname !== "localhost" &&
    u.hostname !== "127.0.0.1")
)
  throw Error(
    "Use an exact HTTPS API origin, or loopback in a development build",
  );
for (const [id, key] of Object.entries(config.keys)) {
  if (
    key.d ||
    key.kty !== "EC" ||
    key.crv !== "P-256" ||
    !key.x ||
    !key.y ||
    (!dev && id.startsWith("dev-"))
  )
    throw Error("Use only environment-appropriate public ES256 keys");
}
if (
  (stage || process.argv.includes("--release")) &&
  (!Object.keys(config.keys).length || u.hostname.endsWith(".invalid"))
)
  throw Error(
    "Release needs the production API origin and public verification keys",
  );
const out = stage
  ? path.join(root, ".private/wxt/public")
  : path.join(root, "release", dev ? "chrome-dev" : "chrome-mv3");
await fs.mkdir(out, { recursive: true });
const src = path.join(root, "apps/extension/src");
await fs.cp(path.join(root, "apps/extension/public"), out, { recursive: true });
const iconDir = path.join(root, "apps/extension/icons");
await fs.cp(iconDir, path.join(out, "icons"), { recursive: true });
await fs.copyFile(
  resolveExt.resolve("@fontsource/inter/files/inter-latin-400-normal.woff2"),
  path.join(out, "inter.woff2"),
);
await notices(out, path.join(root, "apps/extension"), [
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "@fontsource/inter",
  "parse5",
  "entities",
  "jose",
  "zod",
]);
const manifest = {
  manifest_version: 3,
  name: "Bookmark Workspace" + (dev ? " (Development)" : ""),
  version: "0.1.0",
  description: "A private, local bookmark workspace for your new tab.",
  minimum_chrome_version: "120",
  chrome_url_overrides: { newtab: "newtab.html" },
  action: {
    default_popup: "popup.html",
    default_title: "Save to Bookmark Workspace",
  },
  options_ui: { page: "options.html", open_in_tab: true },
  background: { service_worker: "background.js", type: "module" },
  permissions: [
    "activeTab",
    "storage",
    "alarms",
    "identity",
    "contextMenus",
    "favicon",
  ],
  optional_permissions: ["bookmarks", "tabs"],
  host_permissions: [u.origin + "/*"],
  commands: { "quick-save": { description: "Save the current page to Inbox" } },
  icons: Object.fromEntries(
    [16, 32, 48, 128].map((s) => [s, "icons/icon-" + s + ".png"]),
  ),
  content_security_policy: {
    extension_pages:
      "script-src 'self'; object-src 'none'; connect-src " +
      u.origin +
      "; img-src 'self' data:; style-src 'self'; font-src 'self'; base-uri 'none'",
  },
};
if (stage) {
  await fs.writeFile(
    path.join(root, ".private/wxt/manifest.json"),
    JSON.stringify(manifest),
  );
  process.exit(0);
}
await fs.writeFile(
  path.join(out, "manifest.json"),
  JSON.stringify(manifest, null, 2),
);
for (const entry of ["newtab", "popup", "options"])
  await fs.writeFile(
    path.join(out, entry + ".html"),
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Bookmark Workspace</title><link rel="icon" href="icons/icon-32.png"><link rel="stylesheet" href="main.css"><link rel="stylesheet" href="utilities.css"></head><body><div id="app"></div><script type="module" src="main.js"></script></body></html>',
  );
const utility = await postcss([
  tailwind(path.join(root, "apps/extension/tailwind.config.cjs")),
]).process(await fs.readFile(path.join(src, "utility.css"), "utf8"), {
  from: path.join(src, "utility.css"),
});
await fs.writeFile(path.join(out, "utilities.css"), utility.css);
const options = {
  absWorkingDir: root,
  entryPoints: [
    path.join(src, "main.tsx"),
    path.join(src, "browser-entries/background.ts"),
    path.join(src, "browser-entries/search.worker.ts"),
    path.join(src, "browser-entries/preview.worker.ts"),
  ],
  bundle: true,
  entryNames: "[name]",
  outdir: out,
  format: "esm",
  target: "chrome120",
  minify: !dev,
  sourcemap: false,
  legalComments: "eof",
  external: ["/inter.woff2", "/spring-valley.webp", "/wallpapers/*"],
  define: {
    __PUBLIC_CONFIG__: JSON.stringify(config),
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
};
if (process.argv.includes("--watch")) {
  const ctx = await context(options);
  await ctx.watch();
  console.log("Watching", out);
} else {
  await build(options);
  console.log("Built", out);
}
if (process.argv.includes("--zip")) {
  const files = {};
  for (const rel of await fs.readdir(out, { recursive: true })) {
    const f = path.join(out, rel);
    if ((await fs.stat(f)).isFile())
      files[rel.replaceAll("\\", "/")] = new Uint8Array(await fs.readFile(f));
  }
  const bytes = zipSync(files, { level: 6 });
  const zip = path.join(root, "release", "bookmark-workspace-0.1.0.zip");
  await fs.writeFile(zip, bytes);
  await fs.writeFile(
    path.join(root, "release", "build.json"),
    JSON.stringify(
      {
        version: manifest.version,
        createdAt: new Date().toISOString(),
        sha256: createHash("sha256").update(bytes).digest("hex"),
        configuredForAccounts: Object.keys(config.keys).length > 0,
        origin: u.origin,
      },
      null,
      2,
    ),
  );
  console.log("Packaged", zip);
}
