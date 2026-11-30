import { HOME, INBOX, stamp } from "@workspace/domain";
import { stores, type Store } from "./storage-schema";
type Tx = IDBTransaction;
let opening: Promise<IDBDatabase> | undefined;
function open() {
  return (opening ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("bookmark-workspace", 2);
    r.onupgradeneeded = (event) => {
      const db = r.result,
        tx = r.transaction!;
      if (event.oldVersion === 0) {
        for (const s of stores) db.createObjectStore(s, { keyPath: "id" });
        tx.objectStore("spaces").put({
          id: HOME,
          name: "Workspace",
          ...stamp(0),
        });
        tx.objectStore("boards").put({
          id: INBOX,
          spaceId: HOME,
          name: "Inbox",
          collapsed: false,
          ...stamp(0),
        });
      }
      if (event.oldVersion === 1) {
        for (const s of stores)
          if (!db.objectStoreNames.contains(s))
            db.createObjectStore(s, { keyPath: "id" });
        const cursor = tx.objectStore("bookmarks").openCursor();
        cursor.onsuccess = () => {
          const c = cursor.result;
          if (c) {
            c.update({
              ...c.value,
              revision: c.value.revision ?? 1,
              source: c.value.source ?? "workspace",
            });
            c.continue();
          }
        };
      }
    };
    r.onerror = () => {
      opening = undefined;
      no(
        Error(
          "Could not open the workspace. Keep this profile and retry. " +
            r.error?.message,
        ),
      );
    };
    r.onblocked = () => {
      opening = undefined;
      no(Error("Close other workspace tabs to finish the database update."));
    };
    r.onsuccess = () => {
      r.result.onversionchange = () => {
        r.result.close();
        opening = undefined;
      };
      ok(r.result);
    };
  }));
}
export async function transaction<T>(
  names: Store[],
  mode: IDBTransactionMode,
  fn: (tx: Tx) => Promise<T>,
) {
  const db = await open(),
    tx = db.transaction(names, mode);
  const done = new Promise<void>((ok, no) => {
    tx.oncomplete = () => ok();
    tx.onabort = () => no(tx.error ?? Error("Change rolled back"));
    tx.onerror = () => {};
  });
  try {
    const value = await fn(tx);
    await done;
    return value;
  } catch (e) {
    try {
      tx.abort();
    } catch {}
    await done.catch(() => {});
    throw e;
  }
}
