import { z } from "zod";
export const uuid = z.string().uuid(),
  opaque = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const register = z
  .object({
    installationId: uuid,
    installedAt: z.number().int().positive(),
    proof: opaque,
  })
  .strict();
export const authorize = z
  .object({
    installationId: uuid,
    state: opaque,
    challenge: opaque,
    redirect: z.string().url().max(300),
  })
  .strict();
export const exchange = z
  .object({
    installationId: uuid,
    code: opaque,
    verifier: opaque,
    redirect: z.string().url().max(300),
    bootstrap: opaque,
  })
  .strict();
export const refresh = z
  .object({ installationId: uuid, refresh: opaque })
  .strict();
export const checkoutProof = z
  .object({
    razorpay_payment_id: z.string().regex(/^pay_[A-Za-z0-9]+$/),
    razorpay_subscription_id: z.string().regex(/^sub_[A-Za-z0-9]+$/),
    razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
export const usageEvent = z.enum([
  "onboarding_completed",
  "first_bookmark_saved",
  "search_used",
  "project_launched",
]);
export type UsageEvent = z.infer<typeof usageEvent>;
export const usage = z
  .object({ events: z.array(usageEvent).min(1).max(4) })
  .strict();
export const empty = z.object({}).strict();
