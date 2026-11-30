import { defineConfig } from "wxt";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import tailwind from "tailwindcss";
const dir = fileURLToPath(new URL(".", import.meta.url));
const root = path.resolve(dir, "../../..");
const config = JSON.parse(
  fs.readFileSync(process.env.WORKSPACE_PUBLIC_CONFIG!, "utf8"),
);
const manifest = JSON.parse(
  fs.readFileSync(path.join(root, ".private/wxt/manifest.json"), "utf8"),
);
delete manifest.background;
delete manifest.chrome_url_overrides;
delete manifest.options_ui;
delete manifest.action;
export default defineConfig({
  publicDir: path.join(root, ".private/wxt/public"),
  manifest: {
    ...manifest,
    action: { default_title: "Save to Bookmark Workspace" },
  },
  vite: () => ({
    define: { __PUBLIC_CONFIG__: JSON.stringify(config) },
    resolve: {
      dedupe: ["react", "react-dom"],
      alias: [
        {
          find: "@workspace/domain",
          replacement: path.join(root, "packages/domain/index.ts"),
        },
        {
          find: "@workspace/contracts",
          replacement: path.join(root, "packages/contracts/index.ts"),
        },
        {
          find: /^\.\/persistence$/,
          replacement: path.join(dir, "persistence.ts"),
        },
        {
          find: /^\.\/search-engine$/,
          replacement: path.join(dir, "search-engine.ts"),
        },
        { find: /^\.\/drag$/, replacement: path.join(dir, "drag.tsx") },
      ],
    },
    css: {
      postcss: {
        plugins: [
          tailwind({
            content: [path.join(root, "apps/extension/src/**/*.{ts,tsx}")],
            corePlugins: { preflight: false },
          }),
        ],
      },
    },
  }),
});
