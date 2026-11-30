import fs from "node:fs/promises";
import path from "node:path";
import { generateKeyPairSync } from "node:crypto";
import { execFileSync } from "node:child_process";
export default async function setup() {
  await fs.mkdir(".private/e2e", { recursive: true });
  const pair = generateKeyPairSync("ec", { namedCurve: "P-256" }),
    config = {
      origin: "http://localhost:3000",
      issuer: "bookmark-workspace-test",
      audience: "extension",
      keys: { "dev-e2e": pair.publicKey.export({ format: "jwk" }) },
    };
  await fs.writeFile(".private/e2e/public.json", JSON.stringify(config));
  await fs.writeFile(
    ".private/e2e/key.json",
    JSON.stringify(pair.privateKey.export({ format: "jwk" })),
    { mode: 0o600 },
  );
  execFileSync(process.execPath, ["scripts/extension.mjs", "--dev"], {
    env: {
      ...process.env,
      WORKSPACE_PUBLIC_CONFIG: path.resolve(".private/e2e/public.json"),
    },
  });
}
