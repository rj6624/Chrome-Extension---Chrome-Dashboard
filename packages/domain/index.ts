import { z } from "zod";
import { decodeProtectedHeader, importJWK, jwtVerify, type JWK } from "jose";

export const product = {
  name: "Bookmark Workspace",
  hours: 72,
  amount: 100,
  currency: "USD",
  price: "US$1",
  interval: "monthly",
  maxDevices: 3,
} as const;
export const HOUR = 3600_000,
  DAY = 24 * HOUR;
export const INBOX = "00000000-0000-4000-8000-000000000001",
  HOME = "00000000-0000-4000-8000-000000000002";
export const trialEnd = (registered: number, observed: number) =>
  Math.min(registered, observed) + product.hours * HOUR;
export const boundTrialEnd = (installation: number, account?: number) =>
  Math.min(installation, account ?? installation);
export const title = z.string().trim().min(1, "Enter a title").max(500);
export const tags = z
  .array(z.string().trim().min(1).max(64))
  .max(50)
  .transform((items) => [...new Set(items)]);
export const fields = z
  .object({
    title,
    url: z.string().min(1).max(8192),
    note: z.string().max(10000),
    tags,
    favorite: z.boolean(),
  })
  .strict();
export type Fields = z.infer<typeof fields>;
export function launchURL(raw: string) {
  try {
    const url = new URL(raw);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
export const duplicateKey = (raw: string) => launchURL(raw) ?? raw;
export const source = z.enum(["workspace", "chrome", "html"]);
const dates = {
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  position: z.number().finite(),
  deletedAt: z.number().nullable(),
  revision: z.number().int().positive(),
};
export const spaceSchema = z
  .object({ id: z.string().uuid(), name: title, ...dates })
  .strict();
export const boardSchema = spaceSchema.extend({
  spaceId: z.string().uuid(),
  collapsed: z.boolean(),
  col: z.number().int().nonnegative().max(16).optional(),
  row: z.number().int().nonnegative().max(1000).optional(),
});
export const bookmarkSchema = fields
  .extend({
    id: z.string().uuid(),
    boardId: z.string().uuid(),
    source,
    ...dates,
  })
  .strict();
export type Space = z.infer<typeof spaceSchema>;
export type Board = z.infer<typeof boardSchema>;
export type Bookmark = z.infer<typeof bookmarkSchema>;
export const prefsSchema = z
  .object({
    theme: z.enum(["light", "dark", "system"]),
    view: z.enum(["grid", "list"]),
    density: z.enum(["compact", "comfortable"]),
    accent: z.enum(["moss", "blue", "plum"]),
    sidebar: z.boolean(),
    reminder: z.boolean(),
  })
  .strict();
export type Prefs = z.infer<typeof prefsSchema>;
export const defaults: Prefs = {
  theme: "system",
  view: "grid",
  density: "comfortable",
  accent: "moss",
  sidebar: true,
  reminder: true,
};
export const backupSchema = z
  .object({
    schemaVersion: z.literal(2),
    appVersion: z.string().max(80),
    exportedAt: z.string().datetime(),
    spaces: z.array(spaceSchema).max(10000),
    boards: z.array(boardSchema).max(50000),
    bookmarks: z.array(bookmarkSchema).max(100000),
    preferences: prefsSchema,
  })
  .strict()
  .superRefine((b, c) => {
    const s = new Set(b.spaces.map((x) => x.id)),
      d = new Set(b.boards.map((x) => x.id));
    if (
      s.size !== b.spaces.length ||
      d.size !== b.boards.length ||
      new Set(b.bookmarks.map((x) => x.id)).size !== b.bookmarks.length ||
      !s.has(HOME) ||
      !d.has(INBOX) ||
      b.boards.some((x) => !s.has(x.spaceId)) ||
      b.bookmarks.some((x) => !d.has(x.boardId))
    )
      c.addIssue({
        code: "custom",
        message: "Backup contains repeated IDs or missing relationships",
      });
  });
export type Backup = z.infer<typeof backupSchema>;
export const licenseSchema = z.object({
  sub: z.string().min(1),
  installationId: z.string().uuid(),
  kind: z.enum(["trial", "paid", "recovery", "provisional"]),
  v: z.literal(1),
  iat: z.number().int(),
  nbf: z.number().int(),
  exp: z.number().int(),
  boundary: z.number().int(),
});
export type License = z.infer<typeof licenseSchema>;
export function canWrite(l: License | undefined, now: number) {
  const t = Math.floor(now / 1000);
  return (
    !!l &&
    ["trial", "paid"].includes(l.kind) &&
    l.nbf <= t &&
    l.iat <= t + 30 &&
    t < l.exp &&
    t < l.boundary &&
    l.exp <= l.boundary &&
    l.exp - l.iat <= (l.kind === "paid" ? 7 * DAY : 72 * HOUR) / 1000
  );
}
export async function verifyLicense(
  token: string,
  id: string,
  keys: Record<string, JWK>,
  issuer: string,
  audience: string,
  now = Date.now(),
) {
  const { kid, alg } = decodeProtectedHeader(token);
  if (alg !== "ES256" || !kid || !Object.hasOwn(keys, kid))
    throw Error("Unrecognized signing key");
  const key = await importJWK(keys[kid], "ES256");
  const { payload } = await jwtVerify(token, key, {
    issuer,
    audience,
    algorithms: ["ES256"],
    currentDate: new Date(now),
    requiredClaims: ["iat", "nbf", "exp", "sub"],
  });
  const claims = licenseSchema.parse(payload);
  if (claims.installationId !== id)
    throw Error("Sign in on this browser profile");
  return claims;
}
export function stamp(position = Date.now()) {
  const now = Date.now();
  return {
    createdAt: now,
    updatedAt: now,
    revision: 1,
    position,
    deletedAt: null,
  };
}
export const blankFields = (): Fields => ({
  title: "",
  url: "",
  note: "",
  favorite: false,
  tags: [],
});
