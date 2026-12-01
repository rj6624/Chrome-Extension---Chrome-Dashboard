import { build } from "wxt";

// This process owns only the one-shot build. Vite plugins can retain handles
// after WXT has finished writing the bundle and running its completion hooks.
try {
  await build({ browser: "chrome" });
} catch (error) {
  process.exitCode = 1;
  console.error(error);
}
// Flush any piped CI output before ending the isolated build process.
await Promise.all([process.stdout, process.stderr].map(
  (stream) => new Promise((done) => stream.write("", done)),
));
process.exit(process.exitCode ?? 0);
