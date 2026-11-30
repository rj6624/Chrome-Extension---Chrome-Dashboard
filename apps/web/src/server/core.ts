import { MongoClient, type ClientSession, type Document } from "mongodb";
import {
  createHash,
  randomBytes,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";
export class Problem extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export const reject = (
  status: number,
  code: string,
  message: string,
): never => {
  throw new Problem(status, code, message);
};
export function env(name: string) {
  const v = process.env[name];
  if (!v)
    throw new Problem(
      503,
      "CONFIGURATION_REQUIRED",
      "This service is awaiting configuration.",
    );
  return v;
}
export function base() {
  const u = new URL(env("APP_BASE_URL"));
  if (
    (process.env.VERCEL ||
      (u.hostname !== "localhost" && u.hostname !== "127.0.0.1")) &&
    u.protocol !== "https:"
  )
    reject(503, "CONFIGURATION_REQUIRED", "Configure an HTTPS website origin.");
  return u.origin;
}
let pool: Promise<MongoClient> | undefined;
export function client() {
  if (!pool) {
    const uri = env("MONGODB_URI");
    if (
      process.env.VERCEL &&
      !uri.startsWith("mongodb+srv://") &&
      !/[?&]tls=true(&|$)/.test(uri)
    )
      reject(
        503,
        "CONFIGURATION_REQUIRED",
        "Configure an encrypted database connection.",
      );
    pool = new MongoClient(uri, {
      maxPoolSize: 5,
      minPoolSize: 0,
      maxIdleTimeMS: 15000,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    })
      .connect()
      .catch((e) => {
        pool = undefined;
        throw e;
      });
  }
  return pool;
}
export async function collection(name: string) {
  return (await client())
    .db(env("MONGODB_DATABASE"))
    .collection<Document & { _id: string }>(name);
}
export async function atomic<T>(fn: (session: ClientSession) => Promise<T>) {
  const s = (await client()).startSession();
  try {
    return await s.withTransaction(() => fn(s));
  } finally {
    await s.endSession();
  }
}
export const hash = (s: string) =>
  createHash("sha256").update(s).digest("base64url");
export const random = () => randomBytes(32).toString("base64url");
export function mac(
  secret: string,
  data: string | Uint8Array,
  sig: string | null,
) {
  if (!sig || !/^[0-9a-f]{64}$/.test(sig)) return false;
  return timingSafeEqual(
    createHmac("sha256", secret).update(data).digest(),
    Buffer.from(sig, "hex"),
  );
}
export async function bytes(req: Request, max = 16384) {
  const reader = req.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const r = await reader.read();
    if (r.done) break;
    size += r.value.length;
    if (size > max) {
      await reader.cancel();
      reject(413, "TOO_LARGE", "Request is too large.");
    }
    chunks.push(r.value);
  }
  return Buffer.concat(chunks);
}
export async function body<T>(req: Request, schema: z.ZodType<T>) {
  try {
    return schema.parse(JSON.parse((await bytes(req)).toString() || "{}"));
  } catch (e) {
    if (e instanceof Problem) throw e;
    throw new Problem(
      400,
      "INVALID_REQUEST",
      "Check the request fields and try again.",
    );
  }
}
export async function rate(key: string, max: number, window = 3600000) {
  const bucket = Math.floor(Date.now() / window),
    c = await collection("abuseCounters");
  const record = await c.findOneAndUpdate(
    { _id: hash(key) + ":" + bucket },
    {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt: new Date((bucket + 2) * window) },
    },
    { upsert: true, returnDocument: "after" },
  );
  if ((record?.count ?? 0) > max)
    reject(429, "RATE_LIMITED", "Too many attempts. Try again later.");
}
export const netKey = (req: Request) =>
  process.env.VERCEL
    ? (req.headers.get("x-vercel-forwarded-for")?.split(",")[0] ?? "unknown")
    : "local";
export const extensionIds = () =>
  env("ALLOWED_EXTENSION_IDS")
    .split(",")
    .map((v) => v.trim())
    .filter((x) => /^[a-p]{32}$/.test(x));
export function validRedirect(url: string) {
  return extensionIds().some(
    (id) => url === "https://" + id + ".chromiumapp.org/link",
  );
}
export function originAllowed(s: string) {
  return (
    s === base() ||
    extensionIds().some((id) => s === "chrome-extension://" + id)
  );
}
export function failure(e: unknown, requestId: string) {
  const p =
    e instanceof Problem
      ? e
      : new Problem(
          503,
          "SERVICE_UNAVAILABLE",
          "The service is unavailable. Retry in a moment.",
        );
  return Response.json(
    { code: p.code, message: p.message, requestId },
    {
      status: p.status,
      headers: {
        "Cache-Control": "no-store",
        "X-Request-ID": requestId,
        ...(p.status === 429 ? { "Retry-After": "3600" } : {}),
      },
    },
  );
}
