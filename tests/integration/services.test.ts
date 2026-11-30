import { describe, it, expect, vi, afterEach, afterAll } from "vitest";
import { createHmac, randomUUID } from "node:crypto";
import { decodeJwt } from "jose";
import * as license from "../../apps/web/src/server/licensing";
import * as billing from "../../apps/web/src/server/billing";
import {
  collection,
  client,
  hash,
  random,
  rate,
} from "../../apps/web/src/server/core";
import { DAY } from "../../packages/domain";
const redirect =
  "https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.chromiumapp.org/link";
async function grant(user: string, installedAt = Date.now()) {
  const installationId = randomUUID(),
    reg = { installationId, installedAt, proof: random() },
    registration = await license.register(reg),
    verifier = random(),
    state = random();
  const auth = await license.authorize(user, {
    installationId,
    challenge: hash(verifier),
    state,
    redirect,
  });
  const url = new URL(auth.redirect);
  expect(url.searchParams.get("state")).toBe(state);
  return {
    reg,
    exchange: {
      installationId,
      code: url.searchParams.get("code")!,
      verifier,
      redirect,
      bootstrap: registration.bootstrap,
    },
  };
}
afterEach(() => vi.unstubAllGlobals());
afterAll(async () => {
  await (await client()).close();
});
describe("MongoDB installation and session transitions", () => {
  it("preserves initial registration, rejects incorrect PKCE and atomically redeems once", async () => {
    const g = await grant(randomUUID());
    await expect(
      license.exchange({ ...g.exchange, verifier: random() }),
    ).rejects.toMatchObject({ status: 401 });
    await expect(
      license.register({ ...g.reg, proof: random() }),
    ).rejects.toMatchObject({ status: 403 });
    const both = await Promise.allSettled([
      license.exchange(g.exchange),
      license.exchange(g.exchange),
    ]);
    const ok = both.filter((x) => x.status === "fulfilled");
    expect(ok).toHaveLength(1);
    const license1 = ok[0].value;
    expect(decodeJwt(license1.token).kind).toBe("trial");
    const c = await collection("extensionSessions"),
      stored = await c.findOne({ _id: g.reg.installationId });
    expect(stored?.refreshHash).toBe(hash(license1.refresh));
    const rotated = await license.rotate({
      installationId: g.reg.installationId,
      refresh: license1.refresh,
    });
    expect(rotated.refresh).not.toBe(license1.refresh);
    await expect(
      license.rotate({
        installationId: g.reg.installationId,
        refresh: license1.refresh,
      }),
    ).rejects.toMatchObject({ status: 401 });
    await expect(
      license.byBearer(
        new Request("https://example.org", {
          headers: { Authorization: "Bearer " + license1.access },
        }),
      ),
    ).rejects.toMatchObject({ status: 401 });
  });
  it("binds reinstallation to the earliest expiry and enforces the three-profile limit", async () => {
    const user = randomUUID(),
      old = await grant(user, Date.now() - 4 * DAY),
      expired = await license.exchange(old.exchange);
    expect(decodeJwt(expired.token).kind).toBe("recovery");
    const g2 = await grant(user);
    expect(
      decodeJwt((await license.exchange(g2.exchange)).token).boundary,
    ).toBe(decodeJwt(expired.token).boundary);
    const g3 = await grant(user);
    await license.exchange(g3.exchange);
    const fourth = await grant(user);
    await expect(license.exchange(fourth.exchange)).rejects.toMatchObject({
      status: 409,
    });
    await (
      await collection("extensionSessions")
    ).deleteOne({ _id: g2.reg.installationId, user });
    await expect(license.exchange(fourth.exchange)).resolves.toHaveProperty(
      "refresh",
    );
  });
  it("rejects expired codes, unregistered callbacks and exhausted durable quotas", async () => {
    const g = await grant(randomUUID());
    await (
      await collection("authorizationCodes")
    ).updateOne(
      { _id: hash(g.exchange.code) },
      { $set: { expiresAt: new Date(0) } },
    );
    await expect(license.exchange(g.exchange)).rejects.toMatchObject({
      status: 401,
    });
    await expect(
      license.authorize("test", {
        installationId: g.reg.installationId,
        state: random(),
        challenge: random(),
        redirect: "https://example.org/link",
      }),
    ).rejects.toMatchObject({ status: 400 });
    const key = random();
    await rate(key, 1);
    await expect(rate(key, 1)).rejects.toMatchObject({ status: 429 });
  });
});
function providerFixture() {
  let creations = 0,
    state = "created",
    captured = false,
    offline = false;
  const tag = randomUUID().replaceAll("-", ""),
    sid = "sub_" + tag,
    pid = "pay_" + tag,
    invoice = "inv_" + tag,
    now = Math.floor(Date.now() / 1000);
  let operation = "";
  const sub = () => ({
    id: sid,
    plan_id: "plan_fixture",
    status: state,
    current_start: now - 10,
    current_end: now + 20 * 86400,
    paid_count: captured ? 1 : 0,
    notes: { workspace_operation: operation },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.origin !== "https://api.razorpay.com")
        throw Error("Unexpected outbound call");
      if (offline) throw Error("Synthetic provider outage");
      const p = url.pathname;
      if (p.includes("/plans/"))
        return Response.json({
          period: "monthly",
          interval: 1,
          item: { amount: 100, currency: "USD" },
        });
      if (p === "/v1/subscriptions" && init?.method === "POST") {
        creations++;
        operation = JSON.parse(String(init.body)).notes.workspace_operation;
        return Response.json(sub());
      }
      if (p.endsWith("/cancel")) {
        state = "cancelled";
        return Response.json(sub());
      }
      if (p === "/v1/subscriptions/" + sid) return Response.json(sub());
      if (
        p === "/v1/invoices" &&
        url.searchParams.get("subscription_id") === sid
      )
        return Response.json({
          items: captured
            ? [
                {
                  id: invoice,
                  payment_id: pid,
                  status: "paid",
                  currency: "USD",
                  amount_paid: 100,
                  billing_start: now - 10,
                  billing_end: now + 20 * 86400,
                },
              ]
            : [],
        });
      if (p === "/v1/payments/" + pid)
        return Response.json({
          id: pid,
          status: "captured",
          captured: true,
          amount: 100,
          currency: "USD",
          amount_refunded: 0,
          invoice_id: invoice,
        });
      throw Error("Unexpected provider operation");
    }),
  );
  async function event(event: string, id = randomUUID()) {
    const raw = Buffer.from(
      JSON.stringify({
        event,
        payload: {
          subscription: { entity: { id: sid } },
          ...(event === "refund.processed"
            ? { refund: { entity: { payment_id: pid } } }
            : {}),
        },
      }),
    );
    await billing.webhook(
      raw,
      createHmac("sha256", "isolated-webhook").update(raw).digest("hex"),
      id,
    );
    return id;
  }
  return {
    sid,
    pid,
    event,
    creations: () => creations,
    pay: () => {
      captured = true;
      state = "active";
    },
    outage: (v: boolean) => (offline = v),
    proof: {
      razorpay_payment_id: pid,
      razorpay_subscription_id: sid,
      razorpay_signature: createHmac("sha256", "isolated-fixture")
        .update(pid + "|" + sid)
        .digest("hex"),
    },
  };
}
describe("MongoDB commerce with a provider fixture", () => {
  it("reserves one checkout, verifies ownership, processes duplicated and delayed events", async () => {
    const p = providerFixture(),
      user = randomUUID();
    const results = await Promise.allSettled([
      billing.checkout(user),
      billing.checkout(user),
    ]);
    expect(results.some((r) => r.status === "fulfilled")).toBe(true);
    expect(p.creations()).toBe(1);
    await expect(
      billing.verifyCheckout(randomUUID(), p.proof),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      billing.verifyCheckout(user, {
        ...p.proof,
        razorpay_signature: "0".repeat(64),
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(
      (await billing.verifyCheckout(user, p.proof)).paidThrough,
    ).toBeNull();
    p.pay();
    const id = await p.event("subscription.charged");
    await p.event("subscription.charged", id);
    const paid = await billing.summary(user);
    expect(paid.paidThrough).toBeGreaterThan(Date.now());
    expect(await (await collection("periods")).countDocuments({ user })).toBe(
      1,
    );
    await billing.cancel(user);
    expect((await billing.summary(user)).paidThrough).toBe(paid.paidThrough);
    await billing.deletion(user);
    await expect(billing.checkout(user)).rejects.toMatchObject({ status: 409 });
  });
  it("keeps early refunds held, rejects altered webhook bytes, and retries provider failures", async () => {
    const p = providerFixture(),
      user = randomUUID();
    await billing.checkout(user);
    await expect(
      billing.webhook(Buffer.from("{}"), "0".repeat(64), randomUUID()),
    ).rejects.toMatchObject({ status: 400 });
    await p.event("refund.processed");
    p.pay();
    const id = randomUUID();
    p.outage(true);
    await expect(p.event("subscription.charged", id)).rejects.toThrow();
    expect(
      (await (await collection("webhookEvents")).findOne({ _id: id }))?.status,
    ).toBe("retry");
    p.outage(false);
    await p.event("subscription.charged", id);
    expect((await billing.summary(user)).paidThrough).toBeNull();
    expect(
      (await (await collection("periods")).findOne({ _id: p.pid }))?.held,
    ).toBe(true);
  });
});
