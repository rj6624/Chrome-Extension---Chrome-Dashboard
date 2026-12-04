import { it, expect, vi } from "vitest";
import {
  INBOX,
  HOME,
  defaults,
  stamp,
  blankFields,
} from "../../packages/domain";
vi.mock("../../apps/extension/src/license", () => ({
  requireAccess: vi.fn().mockRejectedValue(Error("Expired test entitlement")),
}));
import * as db from "../../apps/extension/src/db";
const board = {
    id: INBOX,
    spaceId: HOME,
    collapsed: false,
    name: "Inbox",
    ...stamp(),
  },
  space = { id: HOME, name: "Workspace", ...stamp() },
  row = {
    ...stamp(),
    ...blankFields(),
    id: crypto.randomUUID(),
    source: "workspace" as const,
    title: "Saved",
    url: "https://example.org",
    boardId: INBOX,
  };
const backup = {
  schemaVersion: 2 as const,
  exportedAt: new Date().toISOString(),
  appVersion: "test",
  boards: [board],
  spaces: [space],
  bookmarks: [row],
  preferences: defaults,
};
const f = {
  title: row.title,
  url: row.url,
  note: "",
  favorite: false,
  tags: [],
};
it.each([
  ["save", () => db.add(f)],
  ["bulk edit", () => db.change([row], { favorite: true })],
  ["create space", () => db.createGroup("Project")],
  ["create board", () => db.createGroup("Board", HOME)],
  ["delete space", () => db.deleteSpace(crypto.randomUUID())],
  ["delete board", () => db.deleteBoard(crypto.randomUUID())],
  ["collapse", () => db.collapse(board)],
  ["move board", () => db.moveBoard(board, board)],
  ["place board", () => db.placeBoard(board, { col: 1, row: 1 }, 4)],
  ["reorder", () => db.reorder(row, row)],
  ["preferences", () => db.prefs({ view: "list" })],
  ["restore", () => db.restore(backup, true, "copy")],
  ["import", () => db.importRows([f], INBOX, "html", false)],
  ["permanent delete", () => db.purge([row])],
] as const)(
  "blocks %s before opening an IndexedDB mutation",
  async (_, operation) => {
    await expect(operation()).rejects.toThrow("Expired test entitlement");
  },
);
