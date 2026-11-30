import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
export async function notices(output, packageRoot, names, append = false) {
  const resolve = createRequire(path.join(packageRoot, "package.json"));
  const sections = [];
  for (const name of names) {
    let dir = path.dirname(resolve.resolve(name)),
      found = false;
    while (dir !== path.dirname(dir)) {
      try {
        const meta = JSON.parse(
          await fs.readFile(path.join(dir, "package.json"), "utf8"),
        );
        if (meta.name === name) {
          const files = (await fs.readdir(dir)).filter((f) =>
            /^(license|licence|copying|ofl)(\.|$)/i.test(f),
          );
          for (const f of files)
            sections.push(
              name +
                " " +
                meta.version +
                "\n" +
                (await fs.readFile(path.join(dir, f), "utf8")),
            );
          found = files.length > 0;
          break;
        }
      } catch {}
      dir = path.dirname(dir);
    }
    if (!found) throw Error("Missing license notice for " + name);
  }
  const file = path.join(output, "THIRD-PARTY-NOTICES.txt");
  await fs.writeFile(file, sections.join("\n\n") + "\n", {
    flag: append ? "a" : "w",
  });
}
