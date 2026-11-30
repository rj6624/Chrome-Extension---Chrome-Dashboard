import net from "node:net";
import path from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
const server = net.createServer();
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const { port } = server.address();
await new Promise((r) => server.close(r));
const origin = "http://127.0.0.1:" + port;
const child = spawn(
  process.execPath,
  [
    path.resolve("node_modules/next/dist/bin/next"),
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    String(port),
  ],
  {
    cwd: path.resolve("apps/web"),
    stdio: "ignore",
    windowsHide: true,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  },
);
try {
  let live = false;
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(origin + "/api/health");
      if (r.ok) {
        live = true;
        break;
      }
    } catch {}
    await delay(100);
  }
  assert(live, "Site did not start");
  for (const [p, needle] of [
    ["/", "Find your links"],
    ["/pricing", "US$1 per month"],
    ["/account", "Your account"],
    ["/checkout", "Monthly subscription"],
    ["/privacy", "Privacy policy draft"],
    ["/robots.txt", "Disallow: /"],
  ]) {
    const r = await fetch(origin + p);
    assert.equal(r.status, 200);
    assert((await r.text()).includes(needle), p);
  }
  const r = await fetch(origin + "/api/health");
  assert.equal((await r.json()).apiVersion, 1);
  console.log("Built site passed 7 local HTTP checks.");
} finally {
  child.kill();
}
