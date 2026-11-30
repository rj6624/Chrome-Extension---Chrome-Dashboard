import { SignJWT, importJWK } from "jose";
import {
  atomic,
  collection,
  env,
  hash,
  random,
  Problem,
  validRedirect,
} from "./core";
import { type ClientSession } from "mongodb";
import { trialEnd, boundTrialEnd, DAY, product } from "@workspace/domain";
import * as contract from "@workspace/contracts";
import type { z } from "zod";
let signing: ReturnType<typeof importJWK> | undefined;
async function mint(
  sub: string,
  id: string,
  kind: "trial" | "paid" | "recovery" | "provisional",
  boundaryMs: number,
) {
  const now = Math.floor(Date.now() / 1000),
    boundary = Math.floor(boundaryMs / 1000);
  const kid = env("LICENSE_SIGNING_KEY_ID"),
    issuer = env("LICENSE_ISSUER");
  if (
    process.env.VERCEL_ENV === "production" &&
    (kid.startsWith("dev-") || issuer.includes("development"))
  )
    throw new Problem(
      503,
      "LICENSE_SETUP",
      "Configure a production signing key.",
    );
  const exp =
    kind === "recovery"
      ? now + 86400
      : Math.min(boundary, now + (kind === "paid" ? 7 : 3) * 86400);
  signing ??= importJWK(
    JSON.parse(env("LICENSE_SIGNING_PRIVATE_KEY")),
    "ES256",
  );
  return new SignJWT({ installationId: id, kind, v: 1, boundary })
    .setProtectedHeader({ alg: "ES256", kid, typ: "JWT" })
    .setSubject(sub)
    .setIssuer(issuer)
    .setAudience(env("LICENSE_AUDIENCE"))
    .setIssuedAt(now)
    .setNotBefore(now)
    .setExpirationTime(exp)
    .sign(await signing);
}
export async function register(d: z.infer<typeof contract.register>) {
  const c = await collection("installations"),
    now = Date.now();
  const first = Math.min(d.installedAt, now),
    bootstrap = random();
  await c.updateOne(
    { _id: d.installationId },
    {
      $setOnInsert: {
        proof: hash(d.proof),
        firstSeenAt: new Date(now),
        trialEndsAt: trialEnd(now, first),
        expiresAt: new Date(now + 30 * DAY),
      },
    },
    { upsert: true },
  );
  const r = await c.findOneAndUpdate(
    { _id: d.installationId, proof: hash(d.proof) },
    {
      $set: {
        bootstrapHash: hash(bootstrap),
        bootstrapExpires: now + 15 * 60000,
        lastSeenAt: new Date(now),
      },
    },
    { returnDocument: "after" },
  );
  if (!r)
    throw new Problem(
      403,
      "INSTALLATION_PROOF",
      "Installation verification failed.",
    );
  return {
    bootstrap,
    token: await mint(
      "installation",
      d.installationId,
      "provisional",
      r.trialEndsAt,
    ),
    serverTime: now,
  };
}
export async function authorize(
  user: string,
  d: z.infer<typeof contract.authorize>,
) {
  if (!validRedirect(d.redirect))
    throw new Problem(400, "INVALID_REDIRECT", "Unknown extension callback.");
  const i = await (
    await collection("installations")
  ).findOne({ _id: d.installationId, bootstrapExpires: { $gt: Date.now() } });
  if (!i)
    throw new Problem(
      401,
      "RETRY_LINK",
      "Restart account linking in the extension.",
    );
  const code = random();
  await (
    await collection("authorizationCodes")
  ).insertOne({
    _id: hash(code),
    user,
    installationId: d.installationId,
    challenge: d.challenge,
    redirect: d.redirect,
    expiresAt: new Date(Date.now() + 3 * 60000),
  });
  const u = new URL(d.redirect);
  u.search = new URLSearchParams({ code, state: d.state }).toString();
  return { redirect: u.href };
}
export async function entitlement(user: string, id: string, s?: ClientSession) {
  const opt = { session: s },
    trial = await (await collection("trials")).findOne({ _id: user }, opt);
  const coverage = await (
    await collection("periods")
  )
    .find(
      {
        user,
        startsAt: { $lte: Date.now() },
        endsAt: { $gt: Date.now() },
        held: false,
      },
      opt,
    )
    .sort({ endsAt: -1 })
    .limit(1)
    .next();
  const paid = coverage?.endsAt ?? 0,
    ends = trial?.endsAt ?? 0;
  return {
    token: await mint(
      user,
      id,
      paid > Date.now() ? "paid" : ends > Date.now() ? "trial" : "recovery",
      paid || ends,
    ),
    serverTime: Date.now(),
  };
}
function credentials() {
  const access = random(),
    refresh = random();
  return {
    access,
    refresh,
    db: {
      accessHash: hash(access),
      refreshHash: hash(refresh),
      accessExpires: Date.now() + 15 * 60000,
    },
  };
}
export async function exchange(d: z.infer<typeof contract.exchange>) {
  return atomic(async (s) => {
    const opt = { session: s },
      codes = await collection("authorizationCodes"),
      inst = await collection("installations"),
      sessions = await collection("extensionSessions"),
      trials = await collection("trials");
    const code = await codes.findOneAndDelete(
      {
        _id: hash(d.code),
        installationId: d.installationId,
        challenge: hash(d.verifier),
        redirect: d.redirect,
        expiresAt: { $gt: new Date() },
      },
      opt,
    );
    const i = await inst.findOne(
      {
        _id: d.installationId,
        bootstrapHash: hash(d.bootstrap),
        bootstrapExpires: { $gt: Date.now() },
      },
      opt,
    );
    if (!code || !i || !validRedirect(d.redirect))
      throw new Problem(
        401,
        "LINK_EXPIRED",
        "Restart account linking in the extension.",
      );
    const user = code.user as string;
    if (
      await (await collection("deletionRequests")).findOne({ _id: user }, opt)
    )
      throw new Problem(
        403,
        "DELETION_PENDING",
        "Account deletion is in progress.",
      );
    // The trial document serializes concurrent device allocations for a single account.
    await trials.updateOne(
      { _id: user },
      {
        $min: {
          endsAt: i.trialEndsAt,
          startedAt: i.trialEndsAt - 72 * 3600000,
        },
        $setOnInsert: {
          activatedAt: new Date(),
          test: env("BILLING_MODE") === "test",
        },
        $inc: { bindingVersion: 1 },
      },
      { ...opt, upsert: true },
    );
    const count = await sessions.countDocuments(
      { user, _id: { $ne: d.installationId }, expiresAt: { $gt: new Date() } },
      opt,
    );
    if (count >= product.maxDevices)
      throw new Problem(
        409,
        "DEVICE_LIMIT",
        "Revoke an older profile in your account first.",
      );
    const t = await trials.findOne({ _id: user }, opt);
    await inst.updateOne(
      { _id: i._id },
      {
        $set: { user, trialEndsAt: boundTrialEnd(i.trialEndsAt, t?.endsAt) },
        $unset: { bootstrapHash: "", expiresAt: "" },
      },
      opt,
    );
    const k = credentials();
    await sessions.replaceOne(
      { _id: i._id },
      {
        _id: i._id,
        user,
        ...k.db,
        linkedAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * DAY),
      },
      { ...opt, upsert: true },
    );
    return {
      access: k.access,
      refresh: k.refresh,
      ...(await entitlement(user, i._id, s)),
    };
  });
}
export async function rotate(d: z.infer<typeof contract.refresh>) {
  return atomic(async (s) => {
    const k = credentials(),
      r = await (
        await collection("extensionSessions")
      ).findOneAndUpdate(
        {
          _id: d.installationId,
          refreshHash: hash(d.refresh),
          expiresAt: { $gt: new Date() },
        },
        { $set: k.db },
        { session: s, returnDocument: "after" },
      );
    if (!r)
      throw new Problem(401, "RELINK", "Sign in again to verify this browser.");
    return {
      access: k.access,
      refresh: k.refresh,
      ...(await entitlement(r.user, r._id, s)),
    };
  });
}
export async function byBearer(req: Request) {
  const h = req.headers.get("authorization") ?? "";
  if (!/^Bearer [\w-]{43}$/.test(h))
    throw new Problem(401, "UNAUTHORIZED", "Sign in again.");
  const row = await (
    await collection("extensionSessions")
  ).findOne({
    accessHash: hash(h.slice(7)),
    accessExpires: { $gt: Date.now() },
    expiresAt: { $gt: new Date() },
  });
  if (!row) throw new Problem(401, "UNAUTHORIZED", "Sign in again.");
  return row;
}
