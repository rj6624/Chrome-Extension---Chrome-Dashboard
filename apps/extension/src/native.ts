import { useEffect, useState } from "react";
import { blankFields, stamp, type Bookmark } from "@workspace/domain";
export type NativeRow = Bookmark & {
  path: string;
  folder: string;
  ancestors: string[];
};
export type NativeFolder = { id: string; path: string; depth: number };
export function treeData(nodes: chrome.bookmarks.BookmarkTreeNode[]) {
  const rows: NativeRow[] = [],
    folders: NativeFolder[] = [];
  const queue = nodes
    .map((node) => ({ node, path: "", ancestors: [] as string[] }))
    .reverse();
  while (queue.length) {
    const { node, path, ancestors } = queue.pop()!;
    if (node.url) {
      rows.push({
        ...blankFields(),
        ...stamp(node.index ?? 0),
        createdAt: node.dateAdded ?? 0,
        id: "chrome-" + node.id,
        boardId: "native",
        title: node.title || node.url,
        url: node.url,
        source: "chrome",
        path,
        folder: ancestors.at(-1) ?? "0",
        ancestors,
      });
      continue;
    }
    const next = [path, node.title].filter(Boolean).join(" / "),
      ids = [...ancestors, node.id];
    if (node.title)
      folders.push({ id: node.id, path: next, depth: ancestors.length });
    for (const child of [...(node.children ?? [])].reverse())
      queue.push({ node: child, path: next, ancestors: ids });
  }
  return { rows, folders };
}
export function useNative() {
  const [tree, set] = useState<{ rows: NativeRow[]; folders: NativeFolder[] }>({
      rows: [],
      folders: [],
    }),
    [granted, grant] = useState(false),
    [error, fail] = useState("");
  useEffect(() => {
    let seq = 0,
      alive = true,
      remove = () => {};
    async function load() {
      const ticket = ++seq;
      try {
        const allowed = await chrome.permissions.contains({
          permissions: ["bookmarks"],
        });
        const tree = allowed
          ? treeData(await chrome.bookmarks.getTree())
          : { rows: [], folders: [] };
        if (alive && ticket === seq) {
          grant(allowed);
          set(tree);
          fail("");
        }
      } catch {
        if (alive && ticket === seq) {
          set({ rows: [], folders: [] });
          grant(false);
          fail(
            "Chrome bookmark access changed. Allow access to view this profile’s bookmarks.",
          );
        }
      }
    }
    function bind() {
      remove();
      const api = chrome.bookmarks,
        events = api
          ? [
              api.onCreated,
              api.onRemoved,
              api.onChanged,
              api.onMoved,
              api.onChildrenReordered,
              api.onImportEnded,
            ]
          : [];
      events.forEach((e) => e.addListener(load));
      remove = () => events.forEach((e) => e.removeListener(load));
      void load();
    }
    bind();
    chrome.permissions.onAdded.addListener(bind);
    chrome.permissions.onRemoved.addListener(bind);
    return () => {
      alive = false;
      remove();
      chrome.permissions.onAdded.removeListener(bind);
      chrome.permissions.onRemoved.removeListener(bind);
    };
  }, []);
  return {
    ...tree,
    granted,
    error,
    request: async () => {
      if (!(await chrome.permissions.request({ permissions: ["bookmarks"] })))
        throw Error("Permission declined. Your workspace is still available.");
    },
  };
}
