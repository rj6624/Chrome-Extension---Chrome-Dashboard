import {
  HOME,
  INBOX,
  stamp,
  defaults,
  fields,
  launchURL,
  title,
  prefsSchema,
  backupSchema,
  type Bookmark,
  type Board,
  type Space,
  type Prefs,
  type Backup,
  type Fields,
} from "@workspace/domain";
import { requireAccess } from "./license";
import { stores, type Store, req } from "./storage-schema";
import { transaction } from "./persistence";
import { resolveBoardGrid } from "./board-grid";
type Tx = IDBTransaction;
export type Data = {
  spaces: Space[];
  boards: Board[];
  bookmarks: Bookmark[];
  preferences: Prefs;
};
const channel = new BroadcastChannel("workspace-changes");

export function onChange(fn: () => void) {
  channel.addEventListener("message", fn);
  window.addEventListener("workspace-write", fn);
  return () => {
    channel.removeEventListener("message", fn);
    window.removeEventListener("workspace-write", fn);
  };
}
async function run<T>(
  names: Store[],
  mode: IDBTransactionMode,
  fn: (tx: Tx) => Promise<T>,
) {
  const result = await transaction(names, mode, fn);
  if (mode === "readwrite") {
    channel.postMessage(1);
    if (typeof window !== "undefined")
      window.dispatchEvent(new Event("workspace-write"));
  }
  return result;
}
const all = <T>(tx: Tx, s: Store): Promise<T[]> =>
  req(tx.objectStore(s).getAll());
async function data(tx: Tx): Promise<Data> {
  const [spaces, boards, bookmarks, p] = await Promise.all([
    all<Space>(tx, "spaces"),
    all<Board>(tx, "boards"),
    all<Bookmark>(tx, "bookmarks"),
    req(tx.objectStore("preferences").get("ui")),
  ]);
  return {
    spaces,
    boards,
    bookmarks,
    preferences: { ...defaults, ...p?.value },
  };
}
export const read = () => run([...stores], "readonly", data);
const backup = (d: Data): Backup => ({
  schemaVersion: 2,
  appVersion: "0.1.0",
  exportedAt: new Date().toISOString(),
  ...d,
});
export const exportData = async () => backup(await read());
async function mutate<T>(f: (tx: Tx) => Promise<T>) {
  await requireAccess();
  return run([...stores], "readwrite", f);
}
async function destination(tx: Tx, id: string) {
  const b = await req(tx.objectStore("boards").get(id));
  if (!b || b.deletedAt) throw Error("Choose an available board");
  return b;
}
export async function add(
  input: Fields,
  boardId = INBOX,
  source: Bookmark["source"] = "workspace",
  allowDuplicate = false,
) {
  const value = fields.parse(input);
  if (!launchURL(value.url)) throw Error("Enter an HTTP or HTTPS URL");
  return mutate(async (tx) => {
    await destination(tx, boardId);
    const rows = await all<Bookmark>(tx, "bookmarks");
    if (
      !allowDuplicate &&
      rows.some(
        (x) =>
          !x.deletedAt &&
          x.boardId === boardId &&
          (launchURL(x.url) ?? x.url) === launchURL(value.url),
      )
    )
      throw Error(
        "This URL is already on this board. Choose Save another copy to duplicate it.",
      );
    const id = crypto.randomUUID();
    await req(
      tx
        .objectStore("bookmarks")
        .add({ id, ...value, boardId, source, ...stamp() }),
    );
    return id;
  });
}
export type Change = { id: string; revision: number };
export async function change(
  items: Change[],
  patch: Partial<
    Fields & { boardId: string; deletedAt: number | null; position: number }
  >,
  extraTags?: string[],
) {
  return mutate(async (tx) => {
    if (patch.boardId) await destination(tx, patch.boardId);
    for (const i of items) {
      const s = tx.objectStore("bookmarks"),
        row: Bookmark = await req(s.get(i.id));
      if (!row || row.revision !== i.revision)
        throw Error(
          "This item changed in another tab. Reopen it and review your edits.",
        );
      const next = {
        ...row,
        ...patch,
        revision: row.revision + 1,
        updatedAt: Date.now(),
      };
      if (extraTags) next.tags = [...new Set([...row.tags, ...extraTags])];
      fields.parse({
        title: next.title,
        url: next.url,
        note: next.note,
        tags: next.tags,
        favorite: next.favorite,
      });
      if (
        patch.url !== undefined &&
        patch.url !== row.url &&
        !launchURL(patch.url)
      )
        throw Error("Enter an HTTP or HTTPS URL");
      await req(s.put(next));
    }
  });
}
export async function createGroup(
  name: string,
  spaceId?: string,
  cell?: { col: number; row: number },
) {
  const n = title.parse(name);
  return mutate(async (tx) => {
    const id = crypto.randomUUID();
    if (spaceId && !(await req(tx.objectStore("spaces").get(spaceId))))
      throw Error("Space is unavailable");
    const coords =
      spaceId &&
      cell &&
      Number.isFinite(cell.col) &&
      Number.isFinite(cell.row)
        ? {
            col: Math.max(0, Math.min(16, Math.floor(cell.col))),
            row: Math.max(0, Math.min(1000, Math.floor(cell.row))),
          }
        : {};
    await req(
      tx
        .objectStore(spaceId ? "boards" : "spaces")
        .add(
          spaceId
            ? { id, name: n, spaceId, collapsed: false, ...stamp(), ...coords }
            : { id, name: n, ...stamp() },
        ),
    );
    if (!spaceId)
      await req(
        tx.objectStore("boards").add({
          id: crypto.randomUUID(),
          spaceId: id,
          name: "Saved links",
          collapsed: false,
          col: 0,
          row: 0,
          ...stamp(),
        }),
      );
    return id;
  });
}
async function trashBookmarksToInbox(tx: Tx, boardIds: Set<string>) {
  const now = Date.now(),
    rows = await all<Bookmark>(tx, "bookmarks"),
    bookmarkStore = tx.objectStore("bookmarks");
  let trashed = 0;
  for (const r of rows) {
    if (!boardIds.has(r.boardId)) continue;
    if (!r.deletedAt) trashed++;
    await req(
      bookmarkStore.put({
        ...r,
        boardId: INBOX,
        deletedAt: r.deletedAt ?? now,
        updatedAt: now,
        revision: r.revision + 1,
      }),
    );
  }
  return trashed;
}
export async function deleteSpace(spaceId: string) {
  if (spaceId === HOME) throw Error("Main page cannot be deleted.");
  return mutate(async (tx) => {
    const space: Space | undefined = await req(
      tx.objectStore("spaces").get(spaceId),
    );
    if (!space) throw Error("Page was already removed.");
    await snapshot(tx);
    const boards = await all<Board>(tx, "boards"),
      boardIds = new Set(
        boards
          .filter((b) => b.spaceId === spaceId && b.id !== INBOX)
          .map((b) => b.id),
      ),
      bookmarks = await trashBookmarksToInbox(tx, boardIds),
      boardStore = tx.objectStore("boards");
    for (const id of boardIds) await req(boardStore.delete(id));
    await req(tx.objectStore("spaces").delete(spaceId));
    return { boards: boardIds.size, bookmarks };
  });
}
export async function deleteBoard(boardId: string) {
  if (boardId === INBOX) throw Error("Inbox board cannot be deleted.");
  return mutate(async (tx) => {
    const board: Board | undefined = await req(
      tx.objectStore("boards").get(boardId),
    );
    if (!board) throw Error("Board was already removed.");
    await snapshot(tx);
    const bookmarks = await trashBookmarksToInbox(tx, new Set([boardId]));
    await req(tx.objectStore("boards").delete(boardId));
    return { bookmarks };
  });
}
export async function collapse(board: Board) {
  return mutate(async (tx) => {
    const b = await destination(tx, board.id);
    if (b.revision !== board.revision) throw Error("Board changed. Try again.");
    await req(
      tx.objectStore("boards").put({
        ...b,
        collapsed: !b.collapsed,
        revision: b.revision + 1,
        updatedAt: Date.now(),
      }),
    );
  });
}
export async function reorder(item: Bookmark, target: Bookmark) {
  return mutate(async (tx) => {
    const s = tx.objectStore("bookmarks"),
      rows = await all<Bookmark>(tx, "bookmarks"),
      moving = rows.find((x) => x.id === item.id),
      before = rows.find((x) => x.id === target.id);
    if (
      !moving ||
      !before ||
      moving.revision !== item.revision ||
      before.revision !== target.revision
    )
      throw Error("List changed. Try again.");
    if (item.id === target.id) return;
    const dest = rows
      .filter(
        (x) => x.boardId === target.boardId && !x.deletedAt && x.id !== item.id,
      )
      .sort(order);
    dest.splice(
      dest.findIndex((x) => x.id === target.id),
      0,
      moving,
    );
    for (const [pos, row] of dest.entries())
      await req(
        s.put({
          ...row,
          boardId: target.boardId,
          position: pos,
          updatedAt: Date.now(),
          revision: row.revision + 1,
        }),
      );
  });
}
export async function placeBoard(
  board: Board,
  target: { col: number; row?: number; swapBoardId?: string },
  colCount: number,
) {
  const cols = Math.max(1, Math.min(16, Math.floor(colCount)));
  return mutate(async (tx) => {
    const store = tx.objectStore("boards"),
      list = (await all<Board>(tx, "boards"))
        .filter((b) => b.spaceId === board.spaceId && !b.deletedAt)
        .sort(order),
      grid = resolveBoardGrid(list, cols),
      moving = grid.byId.get(board.id),
      movingBoard = list.find((b) => b.id === board.id);
    if (!moving || !movingBoard || movingBoard.revision !== board.revision)
      throw Error("Boards changed. Review the current layout.");

    const colStacks: Board[][] = grid.columns.map((colItems) =>
      colItems.map((entry) => entry.board),
    );

    if (target.swapBoardId) {
      if (target.swapBoardId === board.id) return;
      const dest = grid.byId.get(target.swapBoardId);
      const destBoard = list.find((b) => b.id === target.swapBoardId);
      if (!dest || !destBoard)
        throw Error("Target board is unavailable.");
      colStacks[moving.col][moving.row] = destBoard;
      colStacks[dest.col][dest.row] = movingBoard;
    } else {
      const destCol = Math.max(0, Math.min(cols - 1, Math.floor(target.col)));
      colStacks[moving.col].splice(moving.row, 1);
      if (typeof target.row === "number" && Number.isFinite(target.row)) {
        const destRow = Math.max(
          0,
          Math.min(colStacks[destCol].length, Math.floor(target.row)),
        );
        colStacks[destCol].splice(destRow, 0, movingBoard);
      } else {
        colStacks[destCol].push(movingBoard);
      }
    }

    const nextById = new Map<string, { col: number; row: number; pos: number }>();
    for (const [c, colBoards] of colStacks.entries()) {
      for (const [r, item] of colBoards.entries()) {
        nextById.set(item.id, { col: c, row: r, pos: r * cols + c });
      }
    }

    const now = Date.now();
    for (const item of list) {
      const next = nextById.get(item.id);
      if (!next) continue;
      if (
        item.col === next.col &&
        item.row === next.row &&
        item.position === next.pos
      )
        continue;
      await req(
        store.put({
          ...item,
          col: next.col,
          row: next.row,
          position: next.pos,
          updatedAt: now,
          revision: item.revision + 1,
        }),
      );
    }
  });
}
export async function moveBoard(board: Board, before: Board) {
  return mutate(async (tx) => {
    const store = tx.objectStore("boards"),
      list = (await all<Board>(tx, "boards"))
        .filter((b) => b.spaceId === board.spaceId && !b.deletedAt)
        .sort(order),
      from = list.findIndex((b) => b.id === board.id),
      to = list.findIndex((b) => b.id === before.id);
    if (
      from < 0 ||
      to < 0 ||
      list[from]?.revision !== board.revision ||
      list[to]?.revision !== before.revision
    )
      throw Error("Boards changed. Review the current order.");
    if (from === to) return;
    const [moving] = list.splice(from, 1);
    list.splice(to, 0, moving);
    for (const [i, b] of list.entries())
      await req(
        store.put({
          ...b,
          position: i,
          updatedAt: Date.now(),
          revision: b.revision + 1,
        }),
      );
  });
}
export function order(
  a: { position: number; id: string },
  b: { position: number; id: string },
) {
  return a.position - b.position || a.id.localeCompare(b.id);
}
export const prefs = (value: Partial<Prefs>) =>
  mutate(async (tx) => {
    const s = tx.objectStore("preferences");
    await req(
      s.put({
        id: "ui",
        value: prefsSchema.parse({
          ...defaults,
          ...(await req(s.get("ui")))?.value,
          ...value,
        }),
      }),
    );
  });
const SNAP_LIMIT = 32 * 1024 * 1024;
async function snapshot(tx: Tx) {
  const payload = JSON.stringify(backup(await data(tx))),
    bytes = new TextEncoder().encode(payload).length;
  if (bytes > SNAP_LIMIT)
    throw Error(
      "Snapshot exceeds the 32 MiB recovery cap. Export a backup before reducing the library.",
    );
  const s = tx.objectStore("snapshots"),
    old = (
      await all<{ id: string; size: number; createdAt: number }>(
        tx,
        "snapshots",
      )
    ).sort((a, b) => b.createdAt - a.createdAt);
  let used = bytes;
  for (const [i, v] of old.entries()) {
    if (i >= 2 || used + v.size > SNAP_LIMIT) await req(s.delete(v.id));
    else used += v.size;
  }
  await req(
    s.add({
      id: crypto.randomUUID(),
      payload,
      checksum: checksum(payload),
      size: bytes,
      createdAt: Date.now(),
    }),
  );
}
// FNV-1a detects accidental snapshot damage. Signatures are reserved for licensing.
function checksum(value: string) {
  let n = 2166136261;
  for (let i = 0; i < value.length; i++)
    n = Math.imul(n ^ value.charCodeAt(i), 16777619);
  return (n >>> 0).toString(16);
}
export function checkedSnapshot(s: { payload: string; checksum?: string }) {
  if (s.checksum && s.checksum !== checksum(s.payload))
    throw Error("Snapshot checksum failed. Choose a different backup.");
  return s.payload;
}
export const snapshots = () =>
  run(["snapshots"], "readonly", async (tx) =>
    (
      await all<{ id: string; createdAt: number; payload: string }>(
        tx,
        "snapshots",
      )
    ).sort((a, b) => b.createdAt - a.createdAt),
  );
export async function restore(
  input: Backup,
  replace: boolean,
  duplicates: "skip" | "copy",
  signal?: AbortSignal,
) {
  const src = backupSchema.parse(input);
  return mutate(async (tx) => {
    await snapshot(tx);
    if (replace) {
      for (const k of ["bookmarks", "boards", "spaces", "preferences"])
        await req(tx.objectStore(k).clear());
    }
    const dest = await data(tx);
    const spaceMap = new Map<string, string>(),
      boardMap = new Map<string, string>();
    for (const [kind, map] of [
      ["spaces", spaceMap],
      ["boards", boardMap],
    ] as const) {
      for (const r of src[kind]) {
        signal?.throwIfAborted();
        const collision = dest[kind].some((x) => x.id === r.id),
          id =
            !replace && collision && ![HOME, INBOX].includes(r.id)
              ? crypto.randomUUID()
              : r.id;
        map.set(r.id, id);
        if (!replace && collision && id === r.id) continue;
        await req(
          tx.objectStore(kind).put({
            ...r,
            id,
            ...("spaceId" in r ? { spaceId: spaceMap.get(r.spaceId) } : {}),
          }),
        );
      }
    }
    const seen = new Set(
      dest.bookmarks
        .filter((x) => !x.deletedAt)
        .map((x) => x.boardId + "|" + (launchURL(x.url) ?? x.url)),
    );
    let saved = 0,
      skipped = 0;
    const ids = new Set(dest.bookmarks.map((x) => x.id));
    for (const r of src.bookmarks) {
      signal?.throwIfAborted();
      const boardId = boardMap.get(r.boardId)!,
        key = boardId + "|" + (launchURL(r.url) ?? r.url);
      if (!replace && duplicates === "skip" && seen.has(key)) {
        skipped++;
        continue;
      }
      seen.add(key);
      await req(
        tx.objectStore("bookmarks").add({
          ...r,
          id: ids.has(r.id) ? crypto.randomUUID() : r.id,
          boardId,
        }),
      );
      saved++;
    }
    if (replace)
      await req(
        tx.objectStore("preferences").put({ id: "ui", value: src.preferences }),
      );
    return { saved, skipped };
  });
}
export async function importRows(
  rows: Fields[],
  boardId: string,
  source: Bookmark["source"],
  duplicates: boolean,
  signal?: AbortSignal,
) {
  return mutate(async (tx) => {
    await destination(tx, boardId);
    const seen = new Set(
      (await all<Bookmark>(tx, "bookmarks"))
        .filter((x) => x.boardId === boardId && !x.deletedAt)
        .map((x) => launchURL(x.url) ?? x.url),
    );
    let saved = 0,
      skipped = 0;
    for (const row of rows) {
      signal?.throwIfAborted();
      const v = fields.parse(row),
        key = launchURL(v.url) ?? v.url;
      if (seen.has(key) && !duplicates) {
        skipped++;
        continue;
      }
      seen.add(key);
      await req(
        tx
          .objectStore("bookmarks")
          .add({ ...v, id: crypto.randomUUID(), boardId, source, ...stamp() }),
      );
      saved++;
    }
    return { saved, skipped };
  });
}
export async function purge(items: Change[]) {
  return mutate(async (tx) => {
    await snapshot(tx);
    for (const i of items) {
      const s = tx.objectStore("bookmarks"),
        r: Bookmark = await req(s.get(i.id));
      if (!r?.deletedAt || r.revision !== i.revision)
        throw Error("Trash changed. Review it again.");
      await req(s.delete(i.id));
    }
  });
}
export async function erase(confirmation: string) {
  if (confirmation !== "ERASE")
    throw Error("Type ERASE to remove this profile’s workspace.");
  await chrome.storage.session.remove(["pendingSave", "billingDraft"]);
  await run([...stores], "readwrite", async (tx) => {
    for (const s of stores) await req(tx.objectStore(s).clear());
    await req(
      tx
        .objectStore("spaces")
        .add({ id: HOME, name: "Workspace", ...stamp(0) }),
    );
    await req(
      tx.objectStore("boards").add({
        id: INBOX,
        spaceId: HOME,
        name: "Inbox",
        collapsed: false,
        ...stamp(0),
      }),
    );
  });
}
