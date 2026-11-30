import { canWrite, verifyLicense, type License } from "@workspace/domain";
import { config } from "./config";

/** Pricing/billing is currently disabled while plans are marked Coming Soon. */
export const pricingEnabled = false;
export interface PrivateState {
  id?: string;
  installedAt?: number;
  proof?: string;
  bootstrap?: string;
  token?: string;
  access?: string;
  refresh?: string;
  trusted?: number;
  lastCheck?: number;
  failureCount?: number;
  retryAt?: number;
}
export const privateState = async (): Promise<PrivateState> =>
  (await chrome.storage.local.get("account")).account ?? {};
export async function accessState() {
  if (!pricingEnabled) {
    return {
      writable: true,
      label: "All features unlocked · Pricing coming soon",
      claims: undefined as License | undefined,
    };
  }
  const s = await privateState();
  let claims: License | undefined;
  const rollback = Date.now() + 300000 < (s.trusted ?? 0);
  if (s.token && s.id && !rollback)
    try {
      claims = await verifyLicense(
        s.token,
        s.id,
        config.keys,
        config.issuer,
        config.audience,
      );
    } catch {}
  const writable = canWrite(claims, Date.now());
  const label = rollback
    ? "Connect to verify your clock"
    : writable
      ? claims!.kind === "paid"
        ? "Subscription active"
        : "Trial active until " +
          new Date(claims!.boundary * 1000).toLocaleString()
      : s.refresh
        ? "Read-only · verify access"
        : "Activate this browser";
  return { writable, label, claims };
}
export async function requireAccess() {
  if (!pricingEnabled) return;
  if (!(await accessState()).writable)
    throw Error(
      "Editing requires an active trial or subscription. Your saved links are available for recovery and export.",
    );
}
export function accountAction(action: string) {
  return chrome.runtime.sendMessage({ action }).then((r) => {
    if (!r?.ok) throw Error(r?.error ?? "Account service unavailable");
    return r;
  });
}
