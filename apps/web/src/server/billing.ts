import { collection, env, Problem, mac, atomic, random } from "./core";
import { product } from "@workspace/domain";
import type { z } from "zod";
import { checkoutProof } from "@workspace/contracts";
type Sub = {
  id: string;
  plan_id: string;
  status: string;
  current_start: number | null;
  current_end: number | null;
  paid_count: number;
  notes?: Record<string, string>;
};
type Invoice = {
  id: string;
  subscription_id?: string;
  payment_id: string;
  status: string;
  currency: string;
  amount_paid: number;
  billing_start: number;
  billing_end: number;
  short_url?: string;
};
type Payment = {
  id: string;
  status: string;
  captured: boolean;
  amount: number;
  currency: string;
  amount_refunded: number;
  invoice_id: string;
};
export function billingConfig() {
  const mode = env("BILLING_MODE"),
    key = env("RAZORPAY_KEY_ID");
  if (
    !["test", "live"].includes(mode) ||
    !key.startsWith("rzp_" + mode + "_") ||
    (mode === "live" && process.env.VERCEL_ENV !== "production") ||
    env("BILLING_CURRENCY") !== product.currency ||
    Number(env("BILLING_AMOUNT_MINOR")) !== product.amount
  )
    throw new Problem(
      503,
      "BILLING_SETUP",
      "The approved monthly plan is awaiting configuration.",
    );
  return { mode, key, plan: env("RAZORPAY_MONTHLY_PLAN_ID") };
}
export async function provider<T>(
  path: string,
  method = "GET",
  data?: object,
): Promise<T> {
  const { key } = billingConfig();
  const r = await fetch("https://api.razorpay.com/v1/" + path, {
    method,
    cache: "no-store",
    headers: {
      Authorization:
        "Basic " +
        Buffer.from(key + ":" + env("RAZORPAY_KEY_SECRET")).toString("base64"),
      "Content-Type": "application/json",
    },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok)
    throw new Problem(
      503,
      "PROVIDER_UNAVAILABLE",
      "Payment provider confirmation is unavailable. Retry later.",
    );
  return r.json();
}
async function assertPlan() {
  const { plan } = billingConfig(),
    p = await provider<{
      period: string;
      interval: number;
      item: { amount: number; currency: string };
    }>("plans/" + encodeURIComponent(plan));
  if (
    p.period !== "monthly" ||
    p.interval !== 1 ||
    p.item.amount !== product.amount ||
    p.item.currency !== product.currency
  )
    throw new Problem(
      503,
      "PLAN_MISMATCH",
      "The payment plan does not match US$1 per month.",
    );
}
export async function checkout(user: string) {
  const cfg = billingConfig();
  if (await (await collection("deletionRequests")).findOne({ _id: user }))
    throw new Problem(
      409,
      "DELETION_PENDING",
      "Account deletion is in progress.",
    );
  await assertPlan();
  const ops = await collection("billingOperations"),
    subs = await collection("subscriptions");
  const current = await subs.findOne({
    user,
    status: { $nin: ["expired", "completed", "cancelled"] },
  });
  if (current) return { id: current._id, key: cfg.key, status: current.status };
  const operation = random(),
    lock = await atomic(async (s) => {
      const opt = { session: s };
      if (
        await (await collection("deletionRequests")).findOne({ _id: user }, opt)
      )
        throw new Problem(
          409,
          "DELETION_PENDING",
          "Account deletion is in progress.",
        );
      await (
        await collection("accountLocks")
      ).updateOne(
        { _id: user },
        { $inc: { version: 1 } },
        { ...opt, upsert: true },
      );
      return ops.findOneAndUpdate(
        { _id: user },
        { $setOnInsert: { operation, status: "creating", at: new Date() } },
        { ...opt, upsert: true, returnDocument: "after" },
      );
    });
  if (lock?.operation !== operation) {
    if (lock?.providerId) {
      const record = await subs.findOne({ _id: lock.providerId, user });
      if (record)
        return { id: record._id, key: cfg.key, status: record.status };
    }
    throw new Problem(
      409,
      "CHECKOUT_PENDING",
      "A checkout is being confirmed. Check account status before trying again.",
    );
  }
  // A provider timeout is ambiguous. Keep the operation reserved until reconciliation.
  const sub = await provider<Sub>("subscriptions", "POST", {
    plan_id: cfg.plan,
    total_count: 120,
    quantity: 1,
    customer_notify: 0,
    notes: { workspace_operation: operation },
  });
  await recordSubscription(user, sub, operation);
  if (await (await collection("deletionRequests")).findOne({ _id: user })) {
    await cancel(user);
    throw new Problem(
      409,
      "DELETION_PENDING",
      "Account deletion is in progress.",
    );
  }
  return { id: sub.id, key: cfg.key, status: sub.status };
}
async function recordSubscription(user: string, sub: Sub, operation: string) {
  if (
    sub.plan_id !== billingConfig().plan ||
    !/^sub_[A-Za-z0-9]+$/.test(sub.id)
  )
    throw new Problem(409, "PLAN_MISMATCH", "Subscription needs review.");
  await atomic(async (s) => {
    const opt = { session: s };
    await (
      await collection("subscriptions")
    ).updateOne(
      { _id: sub.id, user },
      {
        $set: {
          status: sub.status,
          plan: sub.plan_id,
          mode: billingConfig().mode,
          updatedAt: new Date(),
        },
        $setOnInsert: { user, createdAt: new Date() },
      },
      { ...opt, upsert: true },
    );
    await (
      await collection("billingOperations")
    ).updateOne(
      { _id: user, operation },
      { $set: { providerId: sub.id, status: "created" } },
      opt,
    );
  });
}
export function paidInvoice(sub: Sub, inv: Invoice, p: Payment) {
  return (
    (!inv.subscription_id || sub.id === inv.subscription_id) &&
    inv.payment_id === p.id &&
    p.invoice_id === inv.id &&
    inv.status === "paid" &&
    p.status === "captured" &&
    p.captured === true &&
    inv.currency === product.currency &&
    p.currency === product.currency &&
    inv.amount_paid === product.amount &&
    p.amount === product.amount &&
    p.amount_refunded === 0 &&
    Number.isSafeInteger(inv.billing_start) &&
    Number.isSafeInteger(inv.billing_end) &&
    inv.billing_end > inv.billing_start
  );
}
async function syncSub(id: string) {
  const checkedAt = new Date();
  const sub = await provider<Sub>("subscriptions/" + encodeURIComponent(id));
  let record = await (await collection("subscriptions")).findOne({ _id: id });
  if (!record && sub.notes?.workspace_operation) {
    const op = await (
      await collection("billingOperations")
    ).findOne({ operation: sub.notes.workspace_operation });
    if (op) {
      await recordSubscription(op._id, sub, op.operation);
      record = await (await collection("subscriptions")).findOne({ _id: id });
    }
  }
  if (!record || record.plan !== sub.plan_id) return;
  const user = record.user;
  const invoices = await provider<{ items: Invoice[] }>(
    "invoices?subscription_id=" + encodeURIComponent(id) + "&count=10",
  );
  for (const inv of invoices.items) {
    if (
      !inv.payment_id ||
      inv.status !== "paid" ||
      (inv.subscription_id && inv.subscription_id !== id)
    )
      continue;
    const p = await provider<Payment>(
      "payments/" + encodeURIComponent(inv.payment_id),
    );
    if (!paidInvoice(sub, inv, p)) continue;
    const receipt =
      inv.short_url &&
      /^https:\/\/(?:rzp\.io|rzp\.co|razorpay\.com)\//.test(inv.short_url)
        ? inv.short_url
        : null;
    await (
      await collection("periods")
    ).updateOne(
      { _id: p.id },
      {
        $set: {
          user,
          subscriptionId: id,
          invoiceId: inv.id,
          startsAt: inv.billing_start * 1000,
          endsAt: inv.billing_end * 1000,
          receipt,
          mode: billingConfig().mode,
        },
        $setOnInsert: { held: false, recordedAt: new Date() },
      },
      { upsert: true },
    );
  }
  await (
    await collection("subscriptions")
  ).updateOne(
    {
      _id: id,
      user,
      $or: [
        { lastProviderRead: { $lte: checkedAt } },
        { lastProviderRead: { $exists: false } },
      ],
    },
    {
      $set: {
        status: sub.status,
        lastProviderRead: checkedAt,
        updatedAt: new Date(),
      },
    },
  );
  if (["expired", "cancelled", "completed"].includes(sub.status))
    await (
      await collection("billingOperations")
    ).deleteOne({ _id: user, providerId: id });
}
export async function verifyCheckout(
  user: string,
  d: z.infer<typeof checkoutProof>,
) {
  const record = await (
    await collection("subscriptions")
  ).findOne({ _id: d.razorpay_subscription_id, user });
  if (
    !record ||
    !mac(
      env("RAZORPAY_KEY_SECRET"),
      d.razorpay_payment_id + "|" + record._id,
      d.razorpay_signature,
    )
  )
    throw new Problem(
      400,
      "INVALID_PAYMENT_PROOF",
      "Payment confirmation could not be verified.",
    );
  await syncSub(record._id);
  return summary(user);
}
export async function summary(user: string) {
  const subs = await (
      await collection("subscriptions")
    )
      .find({ user })
      .sort({ createdAt: -1 })
      .limit(1)
      .next(),
    paid = await (
      await collection("periods")
    )
      .find({ user, held: false, startsAt: { $lte: Date.now() } })
      .sort({ endsAt: -1 })
      .limit(1)
      .next(),
    trial = await (await collection("trials")).findOne({ _id: user }),
    del = await (await collection("deletionRequests")).findOne({ _id: user }),
    op = await (await collection("billingOperations")).findOne({ _id: user });
  return {
    providerState: subs?.status ?? (op ? "pending" : "none"),
    paidThrough: paid?.endsAt ?? null,
    trialEndsAt: trial?.endsAt ?? null,
    cancelScheduled: !!subs?.cancelScheduled,
    deletion: del?.status ?? null,
    invoiceId: paid?.invoiceId ?? null,
    receipt: paid?.receipt ?? null,
  };
}
export async function cancel(user: string) {
  const c = await collection("subscriptions"),
    r = await c.findOne({
      user,
      status: { $nin: ["cancelled", "expired", "completed"] },
    });
  if (!r) {
    if (
      await (
        await collection("billingOperations")
      ).findOne({ _id: user, status: "creating" })
    )
      throw new Problem(
        409,
        "CHECKOUT_PENDING",
        "A pending checkout must be reconciled before cancellation.",
      );
    return;
  }
  if (r.cancelScheduled) return;
  const immediate = ["created", "authenticated"].includes(r.status);
  const sub = await provider<Sub>(
    "subscriptions/" + encodeURIComponent(r._id) + "/cancel",
    "POST",
    { cancel_at_cycle_end: immediate ? 0 : 1 },
  );
  await c.updateOne(
    { _id: r._id, user },
    {
      $set: {
        status: sub.status,
        cancelScheduled: true,
        cancelledAt: new Date(),
      },
    },
  );
  if (sub.status === "cancelled")
    await (
      await collection("billingOperations")
    ).deleteOne({ _id: user, providerId: r._id });
}
export async function deletion(user: string) {
  await atomic(async (s) => {
    const opt = { session: s };
    await (
      await collection("accountLocks")
    ).updateOne(
      { _id: user },
      { $inc: { version: 1 } },
      { ...opt, upsert: true },
    );
    await (
      await collection("deletionRequests")
    ).updateOne(
      { _id: user },
      { $setOnInsert: { status: "checking billing", requestedAt: new Date() } },
      { ...opt, upsert: true },
    );
  });
  await (await collection("extensionSessions")).deleteMany({ user });
  await cancel(user);
  await (
    await collection("deletionRequests")
  ).updateOne(
    { _id: user },
    { $set: { status: "awaiting billing closure and erasure review" } },
  );
  return {
    status:
      "Deletion requested. Billing closure and record review are pending.",
  };
}
type EventPayload = {
  event?: string;
  payload?: {
    subscription?: { entity?: { id?: string } };
    refund?: { entity?: { payment_id?: string } };
    dispute?: { entity?: { payment_id?: string } };
    payment?: { entity?: { id?: string } };
  };
};
export async function webhook(
  raw: Buffer,
  signature: string | null,
  id: string | null,
) {
  if (
    !mac(env("RAZORPAY_WEBHOOK_SECRET"), raw, signature) ||
    !id ||
    id.length > 200
  )
    throw new Problem(400, "WEBHOOK_SIGNATURE", "Invalid event.");
  let e: EventPayload;
  try {
    e = JSON.parse(raw.toString());
  } catch {
    throw new Problem(400, "EVENT_JSON", "Invalid event body.");
  }
  const event = e.event ?? "",
    events = await collection("webhookEvents"),
    previous = await events.findOne({ _id: id });
  if (previous?.status === "done") return;
  await events.updateOne(
    { _id: id },
    {
      $inc: { attempts: 1 },
      $setOnInsert: {
        event,
        receivedAt: new Date(),
        mode: billingConfig().mode,
      },
      $set: { status: "processing" },
    },
    { upsert: true },
  );
  try {
    const p =
      e.payload?.refund?.entity?.payment_id ??
      e.payload?.dispute?.entity?.payment_id;
    if (
      p &&
      (event === "refund.processed" || event.startsWith("payment.dispute."))
    ) {
      await (
        await collection("periods")
      ).updateOne(
        { _id: p },
        {
          $set: { held: true, reviewReason: event, updatedAt: new Date() },
          $setOnInsert: { recordedAt: new Date() },
        },
        { upsert: true },
      );
    }
    const sub = e.payload?.subscription?.entity?.id;
    if (sub) await syncSub(sub);
    const owner = sub
      ? (await (await collection("subscriptions")).findOne({ _id: sub }))?.user
      : undefined;
    await events.updateOne(
      { _id: id },
      {
        $set: {
          status: "done",
          completedAt: new Date(),
          ...(owner ? { user: owner } : {}),
        },
      },
    );
  } catch (e) {
    await events.updateOne(
      { _id: id },
      { $set: { status: "retry", error: "Provider or database unavailable" } },
    );
    throw e;
  }
}
export async function reconcile(user: string) {
  const c = await collection("subscriptions"),
    subs = await c.find({ user }).sort({ createdAt: -1 }).limit(3).toArray();
  for (const s of subs) await syncSub(s._id);
  return summary(user);
}
