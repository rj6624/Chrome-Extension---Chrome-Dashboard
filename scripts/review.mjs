import path from "node:path";
import setup from "../tests/browser/setup.mjs";
import { openExtension } from "./browser.mjs";
import { signedTrial, importFixture } from "./dev-profile.mjs";
await setup();
const { ctx, page } = await openExtension(
  path.resolve("release/chrome-dev"),
  undefined,
  { headless: false },
);
try {
  await signedTrial(page, 3600);
  await importFixture(page, 100);
  console.log(
    "Development profile opened with 100 synthetic bookmarks and a one-hour signed test entitlement. Close this browser to end the review.",
  );
  await new Promise((resolve) => ctx.once("close", resolve));
} finally {
  await ctx.close();
}
