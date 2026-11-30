import {
  defaults,
  prefsSchema,
  backupSchema,
  type Backup,
} from "@workspace/domain";
import { download } from "./transfer";
const keys = {
  spaces: [
    "id",
    "name",
    "position",
    "createdAt",
    "updatedAt",
    "deletedAt",
    "revision",
  ],
  boards: [
    "id",
    "name",
    "position",
    "createdAt",
    "updatedAt",
    "deletedAt",
    "revision",
    "spaceId",
    "collapsed",
  ],
  bookmarks: [
    "id",
    "boardId",
    "title",
    "url",
    "note",
    "tags",
    "favorite",
    "position",
    "createdAt",
    "updatedAt",
    "deletedAt",
    "revision",
    "source",
  ],
} as const;
const result = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, no) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
export async function downloadRecovery() {
  const request = indexedDB.open("bookmark-workspace");
  request.onupgradeneeded = () => request.transaction?.abort();
  const old = await result(request);
  try {
    const names = (Object.keys(keys) as (keyof typeof keys)[]).filter((k) =>
      old.objectStoreNames.contains(k),
    );
    if (!names.length) throw Error("No recoverable workspace stores found.");
    const tx = old.transaction(names, "readonly"),
      entries = await Promise.all(
        names.map(async (k) => {
          const rows = await result(tx.objectStore(k).getAll());
          return [
            k,
            rows.map((row) =>
              Object.fromEntries(
                keys[k].map((key) => [
                  key,
                  row[key] ??
                    (key === "revision"
                      ? 1
                      : key === "source"
                        ? "workspace"
                        : row[key]),
                ]),
              ),
            ),
          ] as const;
        }),
      );
    const backup = {
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      appVersion: "0.1.0",
      preferences: defaults,
      ...Object.fromEntries(entries),
    };
    const parsed = backupSchema.safeParse(backup);
    download(
      parsed.success ? "workspace-recovery.json" : "workspace-salvage.json",
      JSON.stringify(
        parsed.success
          ? parsed.data
          : {
              recoveryFormat: "raw-bookmark-stores",
              records: Object.fromEntries(entries),
            },
        null,
        2,
      ),
    );
  } finally {
    old.close();
  }
}
