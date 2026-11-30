import { usageEvent, type UsageEvent } from "@workspace/contracts";
type Usage = { enabled: boolean; pending: UsageEvent[]; sent: UsageEvent[] };
const initial = (): Usage => ({ enabled: false, pending: [], sent: [] });
export const usage = async (): Promise<Usage> =>
  (await chrome.storage.local.get("usage")).usage ?? initial();
export function consent(enabled: boolean) {
  return navigator.locks.request("usage-consent", () =>
    chrome.storage.local.set({ usage: { ...initial(), enabled } }),
  );
}
export async function milestone(name: UsageEvent) {
  if (!(await usage()).enabled) return;
  await navigator.locks.request("usage-consent", async () => {
    const state = await usage();
    if (
      state.enabled &&
      usageEvent.safeParse(name).success &&
      ![...state.sent, ...state.pending].includes(name)
    )
      await chrome.storage.local.set({
        usage: { ...state, pending: [...state.pending, name] },
      });
  });
}
export async function flushUsage(
  send: (events: UsageEvent[]) => Promise<unknown>,
) {
  await navigator.locks.request("usage-consent", async () => {
    const s = await usage();
    if (!s.enabled || !s.pending.length) return;
    await send(s.pending);
    await chrome.storage.local.set({
      usage: {
        enabled: true,
        pending: [],
        sent: [...new Set([...s.sent, ...s.pending])],
      },
    });
  });
}
