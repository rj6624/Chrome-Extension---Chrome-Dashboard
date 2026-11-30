import fs from "node:fs/promises";
import { SignJWT, importJWK } from "jose";
import { fixture } from "./fixtures.mjs";

// Only browser test and review scripts import this helper. The key belongs to the isolated dev bundle.
export async function dismissOnboarding(page) {
  await page
    .locator(".loading-status")
    .waitFor({ state: "detached", timeout: 20000 })
    .catch(() => {});
  const closeGuide = page.getByRole("button", {
    name: "Close welcome guide",
    exact: true,
  });
  const onboarded = await page
    .evaluate(() => localStorage.getItem("workspace-onboarded") === "1")
    .catch(() => true);
  if (!onboarded) {
    await closeGuide.waitFor({ state: "visible", timeout: 1500 }).catch(() => {});
  }
  if (await closeGuide.isVisible().catch(() => false)) {
    await closeGuide.click();
  }
}

export async function signedTrial(page, delta = 3600) {
  const { id, now } = await page.evaluate(async () => {
    const { account } = await chrome.storage.local.get("account");
    return {
      id: account?.id ?? crypto.randomUUID(),
      now: Math.floor(Date.now() / 1000),
    };
  });
  const key = await importJWK(
    JSON.parse(await fs.readFile(".private/e2e/key.json", "utf8")),
    "ES256",
  );
  const issued = Math.min(now - 30, now + delta - 1);
  const token = await new SignJWT({
    installationId: id,
    kind: "trial",
    v: 1,
    boundary: now + delta,
  })
    .setSubject("test-account")
    .setAudience("extension")
    .setIssuer("bookmark-workspace-test")
    .setProtectedHeader({ alg: "ES256", kid: "dev-e2e" })
    .setIssuedAt(issued)
    .setNotBefore(issued)
    .setExpirationTime(now + delta)
    .sign(key);
  await page.evaluate(
    ({ id, token }) =>
      navigator.locks.request("workspace-account", async () => {
        const { account } = await chrome.storage.local.get("account");
        await chrome.storage.local.set({
          account: {
            ...account,
            id,
            token,
            lastCheck: Date.now(),
            trusted: Date.now(),
          },
        });
      }),
    { id, token },
  );
  const control = page
    .getByRole("button", {
      name: delta > 0 ? "Trial active" : "Activate workspace",
      exact: true,
    })
    .or(
      page.getByRole("button", {
        name: "Pricing · Coming soon",
        exact: true,
      }),
    );
  await control.waitFor({ timeout: 20000 });
  await dismissOnboarding(page);
}
export async function importFixture(page, n, backup = fixture(n)) {
  await page.getByRole("button", { name: "Workspace menu" }).click();
  await page.getByRole("button", { name: "Import bookmarks from file or Chrome" }).click();
  const dlg = page.getByRole("dialog");
  await dlg
    .locator("input[type=file]")
    .setInputFiles({
      name: "fixture.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(backup)),
    });
  await dlg.getByRole("button", { name: "Confirm import" }).click();
  await dlg.waitFor({ state: "hidden", timeout: 120000 });
}
