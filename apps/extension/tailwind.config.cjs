module.exports = {
  content: [require("node:path").join(__dirname, "src/**/*.{ts,tsx}")],
  corePlugins: { preflight: false },
  theme: { extend: { colors: { forest: "var(--workspace-forest)" } } },
};
