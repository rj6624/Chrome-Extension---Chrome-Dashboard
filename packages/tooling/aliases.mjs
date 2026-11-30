import { fileURLToPath } from "node:url";
export const aliases = Object.fromEntries(
  ["domain", "contracts"].map((name) => [
    "@workspace/" + name,
    fileURLToPath(new URL("../" + name + "/index.ts", import.meta.url)),
  ]),
);
