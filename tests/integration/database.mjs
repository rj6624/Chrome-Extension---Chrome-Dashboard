import { MongoClient } from "mongodb";
import { spawn, execFileSync } from "node:child_process";
import { randomUUID, generateKeyPairSync } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { setTimeout as delay } from "node:timers/promises";
export default async function setup() {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "bookmark-mongo-"));
  const listener = net.createServer();
  await new Promise((resolve) => listener.listen(0, "127.0.0.1", resolve));
  const { port } = listener.address();
  await new Promise((r) => listener.close(r));
  const host = "127.0.0.1:" + port;
  const daemon = spawn(
    process.env.MONGOD_EXECUTABLE || "mongod",
    [
      "--dbpath",
      folder,
      "--port",
      String(port),
      "--bind_ip",
      "127.0.0.1",
      "--replSet",
      "workspaceTest",
      "--logpath",
      path.join(folder, "mongod.log"),
    ],
    { stdio: "ignore", windowsHide: true },
  );
  const started = new Promise((ok, no) => {
    daemon.once("spawn", ok);
    daemon.once("error", no);
  });
  await started;
  const admin = new MongoClient(
    "mongodb://" + host + "/?directConnection=true",
    { serverSelectionTimeoutMS: 10000 },
  );
  try {
    await admin.connect();
    await admin
      .db("admin")
      .command({
        replSetInitiate: { _id: "workspaceTest", members: [{ _id: 0, host }] },
      });
    for (let i = 0; i < 100; i++) {
      if ((await admin.db("admin").command({ hello: 1 })).isWritablePrimary)
        break;
      await delay(100);
    }
    const pair = generateKeyPairSync("ec", { namedCurve: "P-256" });
    Object.assign(process.env, {
      MONGODB_URI: "mongodb://" + host + "/?replicaSet=workspaceTest",
      MONGODB_DATABASE: "bw_test_" + randomUUID().replaceAll("-", ""),
      APP_BASE_URL: "http://localhost:3000",
      LICENSE_SIGNING_PRIVATE_KEY: JSON.stringify(
        pair.privateKey.export({ format: "jwk" }),
      ),
      LICENSE_SIGNING_KEY_ID: "dev-test",
      LICENSE_ISSUER: "workspace-test",
      LICENSE_AUDIENCE: "test-app",
      ALLOWED_EXTENSION_IDS: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      BILLING_MODE: "test",
      BILLING_CURRENCY: "USD",
      BILLING_AMOUNT_MINOR: "100",
      RAZORPAY_KEY_ID: "rzp_test_fixture",
      RAZORPAY_KEY_SECRET: "isolated-fixture",
      RAZORPAY_WEBHOOK_SECRET: "isolated-webhook",
      RAZORPAY_MONTHLY_PLAN_ID: "plan_fixture",
    });
    execFileSync(process.execPath, ["scripts/db.mjs", "indexes"], {
      stdio: "pipe",
    });
  } catch (e) {
    daemon.kill();
    throw e;
  } finally {
    await admin.close();
  }
  return async () => {
    daemon.kill();
    await Promise.race([
      new Promise((r) => daemon.once("exit", r)),
      delay(4000),
    ]);
    await fs
      .rm(folder, {
        recursive: true,
        force: true,
        maxRetries: 3,
        retryDelay: 150,
      })
      .catch(() => {});
  };
}
