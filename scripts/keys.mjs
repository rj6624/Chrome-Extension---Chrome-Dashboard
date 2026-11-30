import { generateKeyPairSync, randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
const dir = path.resolve(".private");
await fs.mkdir(dir, { recursive: true });
const { privateKey, publicKey } = generateKeyPairSync("ec", {
  namedCurve: "P-256",
});
const kid = "dev-" + randomBytes(6).toString("hex"),
  issuer = "bookmark-workspace-development",
  audience = "bookmark-workspace-extension";
const origin = "http://localhost:3000";
await fs.writeFile(
  path.join(dir, "license.env"),
  "LICENSE_SIGNING_PRIVATE_KEY=" +
    JSON.stringify(privateKey.export({ format: "jwk" })) +
    "\nLICENSE_SIGNING_KEY_ID=" +
    kid +
    "\nLICENSE_ISSUER=" +
    issuer +
    "\nLICENSE_AUDIENCE=" +
    audience +
    "\nAUTH_SECRET=" +
    randomBytes(32).toString("base64url") +
    "\n",
  { flag: "wx", mode: 0o600 },
);
await fs.writeFile(
  path.join(dir, "public.json"),
  JSON.stringify(
    {
      origin,
      issuer,
      audience,
      keys: { [kid]: publicKey.export({ format: "jwk" }) },
    },
    null,
    2,
  ),
  { flag: "wx" },
);
console.log(
  "Development configuration generated under .private. Keep license.env private.",
);
