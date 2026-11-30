import { generateKeyPairSync } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
const { publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
await fs.mkdir(".private", { recursive: true });
const conf = path.resolve(".private/ci-public.json");
await fs.writeFile(
  conf,
  JSON.stringify({
    origin: "https://ci.example.test",
    issuer: "workspace-ci",
    audience: "workspace-ci",
    keys: { "ci-disposable": publicKey.export({ format: "jwk" }) },
  }),
);
execFileSync(process.execPath, ["scripts/wxt-release.mjs"], {
  stdio: "inherit",
  env: { ...process.env, WORKSPACE_PUBLIC_CONFIG: conf },
});
