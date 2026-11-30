export const stores = [
  "spaces",
  "boards",
  "bookmarks",
  "preferences",
  "snapshots",
  "metadata",
] as const;
export type Store = (typeof stores)[number];
export const req = <T>(q: IDBRequest<T>) =>
  new Promise<T>((ok, no) => {
    q.onsuccess = () => ok(q.result);
    q.onerror = () => no(q.error);
  });
