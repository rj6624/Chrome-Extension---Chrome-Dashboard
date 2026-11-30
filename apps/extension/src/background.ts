import { config, configured } from "./config";
import { privateState, type PrivateState } from "./license";
import { add } from "./db";
import { milestone, flushUsage, consent } from "./usage";
import { blankFields, launchURL } from "@workspace/domain";
const b64 = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const secret = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const update = async (delta: Partial<PrivateState>) => {
  await chrome.storage.local.set({
    account: { ...(await privateState()), ...delta },
  });
};
async function post(path: string, body: object, bearer?: string) {
  const res = await fetch(config.origin + "/api/v1/" + path, {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    headers: {
      "Content-Type": "application/json",
      ...(bearer ? { Authorization: "Bearer " + bearer } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw Object.assign(
      Error(
        data.message ??
          "Account service unavailable. Check your connection and retry.",
      ),
      { status: res.status },
    );
  return data;
}
async function install() {
  let s = await privateState();
  if (!s.id) {
    await update({
      id: crypto.randomUUID(),
      installedAt: Date.now(),
      proof: secret(),
    });
    s = await privateState();
  }
  return s;
}
async function register() {
  const s = await install();
  if (!configured)
    throw Error(
      "This review build has no account service. Open the review instructions on your dashboard.",
    );
  const r = await post("installations/register", {
    installationId: s.id,
    installedAt: s.installedAt,
    proof: s.proof,
  });
  await update({
    bootstrap: r.bootstrap,
    trusted: r.serverTime,
    ...(!s.refresh ? { token: r.token } : {}),
  });
  return { ...s, bootstrap: r.bootstrap };
}
async function link() {
  const s = await register(),
    state = secret(),
    verifier = secret(),
    challenge = b64(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(verifier),
        ),
      ),
    ),
    redirect = chrome.identity.getRedirectURL("link");
  const url = new URL("/link", config.origin);
  url.search = new URLSearchParams({
    state,
    challenge,
    redirect,
    installationId: s.id!,
  }).toString();
  const answer = await chrome.identity.launchWebAuthFlow({
    url: url.href,
    interactive: true,
  });
  if (!answer) throw Error("Account linking was cancelled");
  const u = new URL(answer);
  if (
    u.origin + u.pathname !== redirect ||
    u.searchParams.get("state") !== state
  )
    throw Error("Account linking expired. Try again.");
  const r = await post("extension/token", {
    installationId: s.id,
    code: u.searchParams.get("code"),
    verifier,
    redirect,
    bootstrap: s.bootstrap,
  });
  await update({
    refresh: r.refresh,
    access: r.access,
    token: r.token,
    trusted: r.serverTime,
    lastCheck: Date.now(),
    retryAt: 0,
    failureCount: 0,
  });
  await milestone("onboarding_completed");
}
async function verify(force = false) {
  const s = await install();
  if (!configured) {
    if (force) throw Error("Configure an account service to verify access.");
    return;
  }
  if (
    !force &&
    (Date.now() < (s.retryAt ?? 0) ||
      Date.now() - (s.lastCheck ?? 0) < 86400000)
  )
    return;
  try {
    if (s.refresh) {
      const r = await post("extension/refresh", {
        installationId: s.id,
        refresh: s.refresh,
      });
      await update({
        access: r.access,
        refresh: r.refresh,
        token: r.token,
        trusted: r.serverTime,
      });
      await flushUsage((events) => post("usage", { events }, r.access)).catch(
        () => {},
      );
    } else if (!s.bootstrap) await register();
    await update({ lastCheck: Date.now(), retryAt: 0, failureCount: 0 });
  } catch (e) {
    const failures = Math.min(6, (s.failureCount ?? 0) + 1);
    await update({
      failureCount: failures,
      retryAt: Date.now() + Math.min(86400000, 900000 * 2 ** failures),
    });
    if ((e as { status?: number }).status === 401) await clearSession();
    throw e;
  }
}
async function clearSession() {
  const { id, installedAt, proof } = await privateState();
  await chrome.storage.local.set({ account: { id, installedAt, proof } });
  await consent(false);
}
const lock = <T>(fn: () => Promise<T>) =>
  navigator.locks.request("workspace-account", fn);
async function logout() {
  const s = await privateState();
  try {
    if (s.refresh)
      await post("extension/logout", {
        installationId: s.id,
        refresh: s.refresh,
      });
  } catch {
    throw Error(
      "Signed out on this browser. Revoke the profile from Account when online.",
    );
  } finally {
    await clearSession();
  }
}
async function setup() {
  await chrome.storage.local.setAccessLevel({
    accessLevel: "TRUSTED_CONTEXTS",
  });
  await chrome.alarms.create("verify", { periodInMinutes: 60 });
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({
    id: "save",
    title: "Save to Bookmark Workspace",
    contexts: ["page", "link"],
  });
  await lock(() => verify());
}
export function startBackground() {
  chrome.runtime.onInstalled.addListener(() => {
    void setup().catch(() => {});
  });
  chrome.runtime.onStartup.addListener(() => {
    void lock(() => verify()).catch(() => {});
  });
  chrome.alarms.onAlarm.addListener((a) => {
    if (a.name === "verify") void lock(() => verify()).catch(() => {});
  });
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return;
    const actions: Record<string, () => Promise<unknown>> = {
      activate: link,
      verify: () => verify(true),
      initialize: () => verify(),
      logout,
    };
    if (!Object.hasOwn(actions, msg.action)) return;
    lock(actions[msg.action]).then(
      () => reply({ ok: true }),
      (e) => reply({ ok: false, error: e.message }),
    );
    return true;
  });
  async function quickSave(url?: string, title?: string) {
    try {
      if (!url || !launchURL(url))
        throw Error("Only HTTP and HTTPS pages can be saved.");
      await add({ ...blankFields(), title: title || url, url });
    } catch (e) {
      const error = (e as Error).message;
      await chrome.storage.session.set({
        pendingSave: { url: url ?? "", title: title ?? "", error },
      });
      await chrome.tabs.create({
        url: chrome.runtime.getURL("popup.html?pending=1"),
      });
      return;
    }
    await Promise.allSettled([
      milestone("first_bookmark_saved"),
      chrome.action.setBadgeText({ text: "✓" }),
      chrome.action.setTitle({ title: "Saved in Inbox" }),
    ]);
  }
  chrome.contextMenus.onClicked.addListener((i, t) => {
    if (i.menuItemId === "save")
      void quickSave(i.linkUrl ?? i.pageUrl, i.linkUrl ?? t?.title);
  });
  chrome.commands.onCommand.addListener(async (command) => {
    if (command === "quick-save") {
      const [t] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      await quickSave(t?.url, t?.title);
    }
  });
}
