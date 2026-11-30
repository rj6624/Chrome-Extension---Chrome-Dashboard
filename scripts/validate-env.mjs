import { createPrivateKey } from "node:crypto";
export function validateEnv(e = process.env) {
  const missing = [
    "APP_BASE_URL",
    "MONGODB_URI",
    "MONGODB_DATABASE",
    "NEXTAUTH_URL",
    "AUTH_SECRET",
    "EMAIL_PROVIDER_API_KEY",
    "EMAIL_FROM",
    "RAZORPAY_KEY_ID",
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_WEBHOOK_SECRET",
    "RAZORPAY_MONTHLY_PLAN_ID",
    "LICENSE_SIGNING_PRIVATE_KEY",
    "LICENSE_SIGNING_KEY_ID",
    "LICENSE_ISSUER",
    "LICENSE_AUDIENCE",
    "ALLOWED_EXTENSION_IDS",
  ].filter((k) => !e[k]);
  if (missing.length)
    throw Error("Missing environment settings: " + missing.join(", "));
  const origin = new URL(e.APP_BASE_URL);
  if (origin.origin !== e.APP_BASE_URL || e.NEXTAUTH_URL !== origin.origin)
    throw Error(
      "APP_BASE_URL and NEXTAUTH_URL must match the canonical origin.",
    );
  if (e.VERCEL_ENV && origin.protocol !== "https:")
    throw Error("Hosted environments require HTTPS.");
  if (
    e.AUTH_SECRET.length < 32 ||
    !/^[a-p]{32}(,[a-p]{32})*$/.test(e.ALLOWED_EXTENSION_IDS)
  )
    throw Error("Check the session secret length and extension ID allowlist.");
  if (
    e.BILLING_CURRENCY !== "USD" ||
    e.BILLING_AMOUNT_MINOR !== "100" ||
    e.TRIAL_DURATION_HOURS !== "72" ||
    !["test", "live"].includes(e.BILLING_MODE) ||
    !e.RAZORPAY_KEY_ID.startsWith("rzp_" + e.BILLING_MODE + "_")
  )
    throw Error("Check the approved monthly plan and matching key mode.");
  if (e.BILLING_MODE === "live" && e.VERCEL_ENV !== "production")
    throw Error(
      "Live billing requires an explicitly configured production environment.",
    );
  if (e.VERCEL_ENV === "preview" && !e.PREVIEW_EMAIL_ALLOWLIST)
    throw Error("Restrict preview email to test recipients.");
  if (
    e.VERCEL_ENV === "production" &&
    (e.LICENSE_SIGNING_KEY_ID.startsWith("dev-") ||
      e.LICENSE_ISSUER.includes("development") ||
      origin.hostname.endsWith(".invalid"))
  )
    throw Error("Configure production signing and origin settings.");
  try {
    const k = createPrivateKey({
      key: JSON.parse(e.LICENSE_SIGNING_PRIVATE_KEY),
      format: "jwk",
    });
    if (k.asymmetricKeyDetails?.namedCurve !== "prime256v1") throw Error();
  } catch {
    throw Error("Signing key must be a private P-256 JWK.");
  }
}
if (process.env.VERCEL_ENV || process.argv.includes("--check")) {
  validateEnv();
  console.log("Server environment settings validated.");
}
