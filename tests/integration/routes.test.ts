import { it, expect, vi, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import {
  collection,
  client,
  hash,
  random,
} from "../../apps/web/src/server/core";
vi.mock("../../apps/web/src/server/auth", () => ({
  userId: async () => "fixture-owner",
}));
import { POST, DELETE } from "../../apps/web/app/api/v1/[...route]/route";
const ctx = (route: string) => ({
  params: Promise.resolve({ route: route.split("/") }),
});
afterAll(async () => {
  await (await client()).close();
});
it("an authenticated owner cannot revoke another account’s installation", async () => {
  const id = randomUUID(),
    sessions = await collection("extensionSessions");
  await sessions.insertOne({
    _id: id,
    user: "other",
    refreshHash: hash(random()),
    accessHash: hash(random()),
  });
  const res = await DELETE(
    new Request("http://localhost:3000/api/v1/devices/" + id, {
      method: "DELETE",
      headers: { Origin: "http://localhost:3000" },
    }),
    ctx("devices/" + id),
  );
  expect(res.status).toBe(404);
  expect(await sessions.findOne({ _id: id })).toBeTruthy();
});
it("blocks cross-origin cookie mutations before calling a provider", async () => {
  const res = await POST(
    new Request("http://localhost:3000/api/v1/billing/cancel", {
      method: "POST",
      body: "{}",
      headers: { Origin: "https://example.org" },
    }),
    ctx("billing/cancel"),
  );
  expect(res.status).toBe(403);
  expect(res.headers.get("access-control-allow-origin")).toBeNull();
});
it("accepts only content-free usage milestones and deduplicates them", async () => {
  const token = random(),
    id = randomUUID(),
    sessions = await collection("extensionSessions");
  await sessions.insertOne({
    _id: id,
    user: "fixture-usage",
    refreshHash: hash(random()),
    accessHash: hash(token),
    accessExpires: Date.now() + 60000,
    expiresAt: new Date(Date.now() + 60000),
  });
  const send = (body: object) =>
    POST(
      new Request("http://localhost:3000/api/v1/usage", {
        method: "POST",
        body: JSON.stringify(body),
        headers: { Authorization: "Bearer " + token },
      }),
      ctx("usage"),
    );
  expect(
    (await send({ events: ["search_used"], query: "private" })).status,
  ).toBe(400);
  expect((await send({ events: ["search_used", "search_used"] })).status).toBe(
    200,
  );
  expect(
    await (
      await collection("usageEvents")
    ).countDocuments({ user: "fixture-usage" }),
  ).toBe(1);
});
