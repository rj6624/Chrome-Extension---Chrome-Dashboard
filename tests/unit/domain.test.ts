import { describe, it, expect } from "vitest";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import {
  trialEnd,
  boundTrialEnd,
  canWrite,
  verifyLicense,
  DAY,
  HOUR,
  launchURL,
  duplicateKey,
  fields,
  blankFields,
  HOME,
  INBOX,
  backupSchema,
  defaults,
  stamp,
  type License,
} from "../../packages/domain";
import { buildIndex, search } from "../../apps/extension/src/search";
import { parseHTML, toHTML } from "../../apps/extension/src/transfer";
import { resolveBoardGrid } from "../../apps/extension/src/board-grid";
import { mac } from "../../apps/web/src/server/core";
import { paidInvoice } from "../../apps/web/src/server/billing";
import { createHmac } from "node:crypto";
const start = Date.parse("2026-03-07T18:30:00Z"),
  t = start / 1000,
  id = crypto.randomUUID();
const trial: License = {
  sub: "user",
  installationId: id,
  kind: "trial",
  v: 1,
  iat: t,
  nbf: t,
  exp: t + 72 * 3600,
  boundary: t + 72 * 3600,
};
describe("time and entitlement", () => {
  it("uses exactly 72 elapsed hours across a DST change", () => {
    expect(trialEnd(start, start)).toBe(start + 72 * HOUR);
    expect(canWrite(trial, start + 72 * HOUR - 1000)).toBe(true);
    expect(canWrite(trial, start + 72 * HOUR)).toBe(false);
  });
  it("caps offline installations and subsequent accounts at their earliest end", () => {
    expect(trialEnd(start + DAY, start)).toBe(start + 3 * DAY);
    expect(trialEnd(start, start + DAY)).toBe(start + 3 * DAY);
    expect(boundTrialEnd(start + 5 * DAY, start + 3 * DAY)).toBe(
      start + 3 * DAY,
    );
  });
  it.each(["recovery", "provisional"] as const)("denies %s writes", (kind) =>
    expect(canWrite({ ...trial, kind }, start)).toBe(false),
  );
  it("rejects a trial extended to paid grace", () =>
    expect(
      canWrite(
        { ...trial, exp: t + 7 * 86400, boundary: t + 7 * 86400 },
        start,
      ),
    ).toBe(false));
  it("bounds paid coverage and cached verification", () => {
    expect(canWrite({ ...trial, kind: "paid", boundary: t + 20 }, start)).toBe(
      false,
    );
    expect(
      canWrite(
        {
          ...trial,
          kind: "paid",
          exp: t + 8 * 86400,
          boundary: t + 30 * 86400,
        },
        start,
      ),
    ).toBe(false);
  });
});
it("binds signed claims to the product, issuer, key, profile and expiry", async () => {
  const { privateKey, publicKey } = await generateKeyPair("ES256", {
      extractable: true,
    }),
    keys = { one: await exportJWK(publicKey) };
  const jwt = await new SignJWT(trial)
    .setProtectedHeader({ alg: "ES256", kid: "one" })
    .setIssuer("issuer")
    .setAudience("app")
    .sign(privateKey);
  expect((await verifyLicense(jwt, id, keys, "issuer", "app", start)).sub).toBe(
    "user",
  );
  for (const [token, profile, issuer, aud, now] of [
    [jwt, crypto.randomUUID(), "issuer", "app", start],
    [jwt, id, "other", "app", start],
    [jwt, id, "issuer", "else", start],
    [jwt, id, "issuer", "app", start + 3 * DAY],
    ["invalid", id, "issuer", "app", start],
  ] as const)
    await expect(
      verifyLicense(token, profile, keys, issuer, aud, now),
    ).rejects.toThrow();
  const wrong = await generateKeyPair("ES256", { extractable: true });
  await expect(
    verifyLicense(
      jwt,
      id,
      { one: await exportJWK(wrong.publicKey) },
      "issuer",
      "app",
      start,
    ),
  ).rejects.toThrow();
});
it("rejects unusable links while preserving meaningful URL components", () => {
  for (const v of [
    "data:text/plain,test",
    "about:blank",
    "javascript:void(0)",
    "file:///home/test",
    "invalid",
  ])
    expect(launchURL(v)).toBeNull();
  expect(duplicateKey("https://EXAMPLE.org/A?q=1#z")).toBe(
    "https://example.org/A?q=1#z",
  );
  expect(duplicateKey("https://example.org/A?q=1#z")).not.toBe(
    duplicateKey("https://example.org/a?q=1"),
  );
});
it("enforces field and tag limits", () => {
  for (const v of [
    { title: "a".repeat(501) },
    { url: "x".repeat(8193) },
    { note: "n".repeat(10001) },
    { tags: ["x".repeat(65)] },
    { tags: Array(51).fill("t") },
  ])
    expect(
      fields.safeParse({
        ...blankFields(),
        title: "Test",
        url: "https://example.org",
        ...v,
      }).success,
    ).toBe(false);
});
const base = {
  source: "Workspace" as const,
  url: "https://example.org",
  note: "",
  tags: ["design"],
  board: "References",
  space: "Studio",
  favorite: false,
};
it("ranks exact titles and indexes workspace metadata locally", () => {
  const index = buildIndex([
    { ...base, id: "1", title: "Reading notes", note: "Figma" },
    { ...base, id: "2", title: "Figma" },
  ]);
  expect(search(index, "figma")).toEqual(["2", "1"]);
  expect(search(index, "studi")).toHaveLength(2);
  expect(search(index, "figmo")).toEqual(["2"]);
  expect(search(index, "design references")).toHaveLength(2);
});
it("parses inert HTML and flags unsafe imported schemes without executing them", () => {
  const raw =
    '<DL><p><DT><A HREF="https://example.org/?a=1&amp;b=2">A &amp; B</A><DT><A HREF="about:blank">Internal</A></DL>';
  const rows = parseHTML(raw);
  expect(rows[0].title).toBe("A & B");
  expect(rows[0].url).toContain("&b=2");
  expect(launchURL(rows[1].url)).toBeNull();
  expect(() => parseHTML("<div>".repeat(140) + "x")).toThrow(/nesting/);
});
it("rejects orphan records and secret fields in backups", () => {
  const d = {
    schemaVersion: 2 as const,
    exportedAt: new Date().toISOString(),
    appVersion: "1",
    preferences: defaults,
    spaces: [{ id: HOME, name: "Home", ...stamp() }],
    boards: [
      { id: INBOX, name: "Inbox", spaceId: HOME, collapsed: false, ...stamp() },
    ],
    bookmarks: [
      {
        ...blankFields(),
        ...stamp(),
        id: crypto.randomUUID(),
        boardId: INBOX,
        source: "workspace" as const,
        url: "https://example.org",
        title: "<Research>",
      },
    ],
  };
  expect(backupSchema.parse(d).bookmarks).toHaveLength(1);
  expect(toHTML(d)).toContain("&lt;Research&gt;");
  expect(backupSchema.safeParse({ ...d, boards: [] }).success).toBe(false);
  expect(backupSchema.safeParse({ ...d, refresh: "secret" }).success).toBe(
    false,
  );
});
it("checks the original webhook bytes using the provider HMAC", () => {
  const b = Buffer.from('{ "event": "test" }');
  const sig = createHmac("sha256", "test-only").update(b).digest("hex");
  expect(mac("test-only", b, sig)).toBe(true);
  expect(mac("test-only", Buffer.from('{"event":"test"}'), sig)).toBe(false);
  expect(mac("test-only", b, "bad")).toBe(false);
});
it("requires an actual paid invoice and linked captured payment", () => {
  const s = {
      id: "sub_x",
      plan_id: "plan_x",
      status: "active",
      current_start: 1,
      current_end: 100,
      paid_count: 1,
    },
    i = {
      id: "inv_x",
      subscription_id: s.id,
      payment_id: "pay_x",
      status: "paid",
      currency: "USD",
      amount_paid: 100,
      billing_start: 1,
      billing_end: 100,
    },
    p = {
      id: i.payment_id,
      status: "captured",
      captured: true,
      amount: 100,
      currency: "USD",
      amount_refunded: 0,
      invoice_id: i.id,
    };
  expect(paidInvoice(s, i, p)).toBe(true);
  for (const patch of [
    { status: "authorized" },
    { amount: 0 },
    { amount_refunded: 100 },
    { invoice_id: "other" },
    { currency: "INR" },
  ])
    expect(paidInvoice(s, i, { ...p, ...patch })).toBe(false);
  expect(paidInvoice(s, { ...i, billing_end: 0 }, p)).toBe(false);
  expect(paidInvoice(s, { ...i, subscription_id: "other" }, p)).toBe(false);
});
it("resolves independent vertical column stacks without syncing horizontal row heights", () => {
  const b1 = {
    id: INBOX,
    spaceId: HOME,
    name: "Inbox",
    collapsed: false,
    col: 2,
    row: 0,
    ...stamp(0),
  };
  const b2 = {
    id: crypto.randomUUID(),
    spaceId: HOME,
    name: "Alpha",
    collapsed: false,
    col: 4,
    row: 0,
    ...stamp(1),
  };
  const b3 = {
    id: crypto.randomUUID(),
    spaceId: HOME,
    name: "Unplaced",
    collapsed: false,
    ...stamp(2),
  };
  const b4 = {
    id: crypto.randomUUID(),
    spaceId: HOME,
    name: "Under Inbox",
    collapsed: false,
    col: 2,
    row: 1,
    ...stamp(3),
  };
  const wide = resolveBoardGrid([b1, b2, b3, b4], 5);
  expect(wide.columns[2].map((e) => e.board.name)).toEqual([
    "Inbox",
    "Under Inbox",
  ]);
  expect(wide.columns[4].map((e) => e.board.name)).toEqual(["Alpha"]);
  expect(wide.columns[0].map((e) => e.board.name)).toEqual(["Unplaced"]);
  expect(wide.addCol).toBe(1);
  expect(wide.addCell).toEqual({ col: 1, row: 0 });

  const narrow = resolveBoardGrid([b1, b2, b3, b4], 3);
  expect(narrow.columns[2].map((e) => e.board.name)).toContain("Inbox");
  expect(narrow.columns[2].map((e) => e.board.name)).toContain("Alpha");

  const single = resolveBoardGrid([b1, b2, b3, b4], 1);
  expect(single.columns[0].map((e) => e.board.name)).toEqual([
    "Inbox",
    "Alpha",
    "Under Inbox",
    "Unplaced",
  ]);
});
