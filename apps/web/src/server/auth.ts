import path from "node:path";
import { existsSync } from "node:fs";
import { env, base, Problem, rate } from "./core";
// The provider runtime is installed independently so the public site and local backup tools can build offline.
const dir = existsSync(path.join(process.cwd(), "auth-runtime/package.json"))
  ? process.cwd()
  : path.join(process.cwd(), "apps/web");
const plugins = process
  .getBuiltinModule("node:module")
  .createRequire(path.join(dir, "auth-runtime/package.json"));
let options: Record<string, unknown> | undefined;
function load(name: string) {
  try {
    return plugins(name);
  } catch {
    throw new Problem(
      503,
      "AUTH_SETUP",
      "Verified email sign-in is awaiting provider setup.",
    );
  }
}
async function sendMail({
  identifier,
  url,
}: {
  identifier: string;
  url: string;
}) {
  if (
    process.env.VERCEL_ENV === "preview" &&
    !env("PREVIEW_EMAIL_ALLOWLIST").split(",").includes(identifier)
  )
    throw new Error("Preview recipient unavailable");
  await rate("email:" + identifier.toLowerCase(), 5);
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env("EMAIL_PROVIDER_API_KEY"),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env("EMAIL_FROM"),
      to: [identifier],
      subject: "Sign in to Bookmark Workspace",
      text:
        "Use this one-time link to verify your email and sign in. It expires in 10 minutes.\n\n" +
        url,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw Error("Email delivery unavailable");
}
export function authOptions() {
  if (options) return options;
  if (env("NEXTAUTH_URL") !== base() || env("AUTH_SECRET").length < 32)
    throw new Problem(
      503,
      "AUTH_SETUP",
      "Check the sign-in service configuration.",
    );
  const { MongoClient } = load("mongodb"),
    { MongoDBAdapter } = load("@next-auth/mongodb-adapter");
  const client = new MongoClient(env("MONGODB_URI"), {
    maxPoolSize: 3,
    serverSelectionTimeoutMS: 5000,
  });
  const adapter = MongoDBAdapter(client, {
    databaseName: env("MONGODB_DATABASE"),
  });
  options = {
    adapter,
    secret: env("AUTH_SECRET"),
    session: { strategy: "database", maxAge: 30 * 86400 },
    useSecureCookies: base().startsWith("https:"),
    providers: [
      load("next-auth/providers/email").default({
        from: env("EMAIL_FROM"),
        maxAge: 600,
        sendVerificationRequest: sendMail,
        normalizeIdentifier: (s: string) => {
          const t = s.trim();
          if (!/^[^@\s,]+@[^@\s,]+$/.test(t)) throw Error("Invalid address");
          const at = t.lastIndexOf("@");
          return t.slice(0, at) + "@" + t.slice(at + 1).toLowerCase();
        },
      }),
    ],
    callbacks: {
      session: ({
        session,
        user,
      }: {
        session: { user: { id?: string } };
        user: { id: string };
      }) => {
        session.user.id = user.id;
        return session;
      },
      redirect: ({ url }: { url: string }) => {
        const u = new URL(url, base());
        return u.origin === base() ? u.href : base();
      },
    },
    logger: { error: () => {}, warn: () => {}, debug: () => {} },
  };
  return options;
}
export function handler() {
  return load("next-auth").default(authOptions());
}
export async function userId() {
  const session = await load("next-auth").getServerSession(authOptions());
  if (!session?.user?.id)
    throw new Problem(401, "LOGIN_REQUIRED", "Verify your email to continue.");
  return String(session.user.id);
}
