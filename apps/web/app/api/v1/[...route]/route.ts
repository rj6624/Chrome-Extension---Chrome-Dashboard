import * as schema from "@workspace/contracts";
import {
  body,
  base,
  collection,
  extensionIds,
  failure,
  hash,
  netKey,
  originAllowed,
  Problem,
  rate,
} from "../../../../src/server/core";
import { userId } from "../../../../src/server/auth";
import * as license from "../../../../src/server/licensing";
import * as billing from "../../../../src/server/billing";
export const runtime = "nodejs",
  dynamic = "force-dynamic";
async function dispatch(
  req: Request,
  ctx: { params: Promise<{ route: string[] }> },
) {
  const rid = crypto.randomUUID(),
    origin = req.headers.get("origin");
  let response: Response;
  let allowed = false;
  try {
    if (origin) {
      allowed = originAllowed(origin);
      if (!allowed)
        throw new Problem(403, "ORIGIN", "Unrecognized request origin.");
    }
    const path = (await ctx.params).route.join("/"),
      m = req.method;
    const route = m + " " + path;
    let result: unknown;
    if (m === "OPTIONS") result = {};
    else {
      await rate("api:" + netKey(req), 300);
      if (route === "POST installations/register") {
        await rate("register:" + netKey(req), 20);
        result = await license.register(await body(req, schema.register));
      } else if (route === "POST extension/token")
        result = await license.exchange(await body(req, schema.exchange));
      else if (route === "POST extension/refresh")
        result = await license.rotate(await body(req, schema.refresh));
      else if (route === "POST extension/logout") {
        const d = await body(req, schema.refresh);
        await (
          await collection("extensionSessions")
        ).deleteOne({ _id: d.installationId, refreshHash: hash(d.refresh) });
        result = { ok: true };
      } else if (route === "POST usage") {
        const i = await license.byBearer(req),
          d = await body(req, schema.usage),
          c = await collection("usageEvents");
        for (const event of new Set(d.events))
          await c.updateOne(
            { _id: hash(i.user + "|" + event) },
            {
              $setOnInsert: {
                user: i.user,
                event,
                at: new Date(),
                expiresAt: new Date(Date.now() + 90 * 86400000),
              },
            },
            { upsert: true },
          );
        result = { ok: true };
      } else if (
        route === "POST license/verify" ||
        route === "POST trial/activate"
      ) {
        await body(req, schema.empty);
        const i = await license.byBearer(req);
        result = await license.entitlement(i.user, i._id);
      } else {
        if (m !== "GET" && origin !== base())
          throw new Problem(
            403,
            "ORIGIN",
            "Open this action from the account website.",
          );
        const user = await userId();
        await rate("user:" + user, 180);
        if (route === "POST extension/authorize")
          result = await license.authorize(
            user,
            await body(req, schema.authorize),
          );
        else if (route === "GET account" || route === "GET billing/status")
          result = await billing.summary(user);
        else if (route === "GET devices")
          result = {
            devices: await (
              await collection("extensionSessions")
            )
              .find(
                { user, expiresAt: { $gt: new Date() } },
                { projection: { _id: 1, linkedAt: 1 } },
              )
              .toArray(),
          };
        else if (m === "DELETE" && path.startsWith("devices/")) {
          const id = schema.uuid.safeParse(path.slice(8));
          if (!id.success)
            throw new Problem(400, "INVALID_DEVICE", "Invalid device.");
          const r = await (
            await collection("extensionSessions")
          ).deleteOne({ _id: id.data, user });
          if (!r.deletedCount)
            throw new Problem(404, "NOT_FOUND", "Profile unavailable.");
          result = { ok: true };
        } else if (route === "POST billing/verify")
          result = await billing.verifyCheckout(
            user,
            await body(req, schema.checkoutProof),
          );
        else {
          await body(req, schema.empty);
          if (route === "POST billing/checkout")
            result = await billing.checkout(user);
          else if (route === "POST billing/cancel") {
            await billing.cancel(user);
            result = await billing.summary(user);
          } else if (route === "POST billing/reconcile") {
            await rate("reconcile:" + user, 12);
            result = await billing.reconcile(user);
          } else if (route === "POST account/deletion-request")
            result = await billing.deletion(user);
          else throw new Problem(404, "NOT_FOUND", "Unknown route.");
        }
      }
    }
    response = Response.json(result ?? { ok: true }, {
      headers: { "Cache-Control": "no-store", "X-Request-ID": rid },
    });
  } catch (e) {
    response = failure(e, rid);
  }
  if (allowed && origin) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Vary", "Origin");
    response.headers.set(
      "Access-Control-Allow-Headers",
      "Authorization, Content-Type",
    );
    response.headers.set(
      "Access-Control-Allow-Methods",
      "GET, POST, DELETE, OPTIONS",
    );
  }
  return response;
}
export {
  dispatch as GET,
  dispatch as POST,
  dispatch as DELETE,
  dispatch as OPTIONS,
};
