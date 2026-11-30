import { test, expect } from "@playwright/test";
import path from "node:path";
import { openExtension } from "../../scripts/browser.mjs";
import { dismissOnboarding, signedTrial } from "../../scripts/dev-profile.mjs";

test("a failed popup save survives a visit to billing and can be saved after activation", async () => {
  const { ctx, page, id } = await openExtension(
    path.resolve("release/chrome-dev"),
  );
  try {
    await dismissOnboarding(page);
    const pricingDisabled = await page
      .getByRole("button", { name: "Pricing · Coming soon", exact: true })
      .isVisible();
    await ctx.route("http://localhost:3000/account", (route) =>
      route.fulfill({ body: "Test account destination" }),
    );
    const popup = await ctx.newPage();
    const url = "chrome-extension://" + id + "/popup.html";
    await popup.goto(url);
    await popup.getByLabel("Title", { exact: true }).fill("Research draft");
    await popup
      .getByLabel("URL", { exact: true })
      .fill(pricingDisabled ? "javascript:alert(1)" : "https://example.org/draft");
    await popup.getByLabel("Note", { exact: true }).fill("Keep before billing");
    await popup.getByLabel(/Tags/).fill("research, local");
    await popup.getByRole("button", { name: "Save bookmark" }).click();
    if (!pricingDisabled) {
      await expect(popup.getByRole("alert")).toContainText("Editing requires");
      const billingTab = ctx.waitForEvent("page");
      await popup.getByRole("link", { name: "Account and billing" }).click();
      await (await billingTab).close();
      await popup.close();
      await signedTrial(page);
      const resumed = await ctx.newPage();
      await resumed.goto(url);
      await expect(resumed.getByRole("status")).toContainText(
        "Resumed your unsaved bookmark",
      );
      await expect(resumed.getByLabel("Note", { exact: true })).toHaveValue(
        "Keep before billing",
      );
      await expect(resumed.getByLabel(/Tags/)).toHaveValue("research, local");
      await resumed.getByRole("button", { name: "Save bookmark" }).click();
    } else {
      await expect(popup.getByRole("alert")).toBeVisible();
      await expect(popup.getByLabel("Note", { exact: true })).toHaveValue(
        "Keep before billing",
      );
      await expect(popup.getByLabel(/Tags/)).toHaveValue("research, local");
      await popup
        .getByLabel("URL", { exact: true })
        .fill("https://example.org/draft");
      await popup.getByRole("button", { name: "Save bookmark" }).click();
      await expect(popup.getByRole("status")).toContainText(
        "Bookmark saved on this browser",
      );
    }
    await expect(
      page.getByRole("link", { name: "Research draft" }),
    ).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(
          async () =>
            (await chrome.storage.session.get("billingDraft")).billingDraft ??
            null,
        ),
      )
      .toBeNull();
  } finally {
    await ctx.close();
  }
});
