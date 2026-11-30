import Dexie from "dexie";
import { HOME, INBOX, stamp } from "@workspace/domain";
import type { Store } from "../src/storage-schema";
const db = new Dexie("bookmark-workspace");
db.version(0.1).stores({
  spaces: "id",
  boards: "id",
  bookmarks: "id",
  preferences: "id",
});
db.version(0.2)
  .stores({
    spaces: "id",
    boards: "id",
    bookmarks: "id",
    preferences: "id",
    snapshots: "id",
    metadata: "id",
  })
  .upgrade((tx) =>
    tx
      .table("bookmarks")
      .toCollection()
      .modify((r) => {
        r.revision ??= 1;
        r.source ??= "workspace";
      }),
  );
db.on("populate", async (tx) => {
  await tx.table("spaces").add({ id: HOME, name: "Workspace", ...stamp(0) });
  await tx
    .table("boards")
    .add({
      id: INBOX,
      spaceId: HOME,
      name: "Inbox",
      collapsed: false,
      ...stamp(0),
    });
});
export async function transaction<T>(
  names: Store[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => Promise<T>,
) {
  return db.transaction(mode === "readonly" ? "r" : "rw", names, (tx) =>
    fn(tx.idbtrans!),
  );
}
