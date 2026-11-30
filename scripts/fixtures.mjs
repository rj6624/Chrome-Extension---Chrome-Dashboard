import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
const HOME = "00000000-0000-4000-8000-000000000002",
  INBOX = "00000000-0000-4000-8000-000000000001";
export function fixture(n) {
  const now = Date.now(),
    stamp = {
      createdAt: now,
      updatedAt: now,
      position: 0,
      revision: 1,
      deletedAt: null,
    };
  const names = [
    "Research notes",
    "Interface patterns",
    "Reading list",
    "Project brief",
    "Design references",
    "Release checklist",
    "Documentation",
    "Workshop resources",
  ];
  return {
    schemaVersion: 2,
    exportedAt: new Date(now).toISOString(),
    appVersion: "0.1.0",
    spaces: [{ id: HOME, name: "Workspace", ...stamp }],
    boards: [
      { id: INBOX, spaceId: HOME, name: "Inbox", collapsed: false, ...stamp },
    ],
    bookmarks: Array.from({ length: n }, (_, i) => ({
      ...stamp,
      position: i,
      id: randomUUID(),
      boardId: INBOX,
      title: names[i % names.length] + " " + (i + 1),
      url: "https://example.org/resources/" + (i + 1),
      note: "Synthetic reference for a workspace test.",
      tags: [["research", "design", "reading", "project"][i % 4]],
      source: "workspace",
      favorite: i % 7 === 0,
    })),
    preferences: {
      theme: "system",
      view: "grid",
      density: "comfortable",
      sidebar: true,
      accent: "moss",
      reminder: false,
    },
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const n = Number(process.argv[2] ?? 100);
  if (![100, 1000, 10000].includes(n)) throw Error("Choose 100, 1000 or 10000");
  await fs.mkdir(".private", { recursive: true });
  await fs.writeFile(
    ".private/fixture-" + n + ".json",
    JSON.stringify(fixture(n)),
  );
  console.log("Generated", n, "synthetic bookmarks");
}
