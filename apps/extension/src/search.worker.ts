import { buildIndex, search, type SearchDoc } from "./search-engine";
export function startSearch() {
  let index = buildIndex([]);
  self.onmessage = (
    e: MessageEvent<{ docs?: SearchDoc[]; query: string; seq: number }>,
  ) => {
    if (e.data.docs) index = buildIndex(e.data.docs);
    self.postMessage({
      seq: e.data.seq,
      built: !!e.data.docs,
      ids: search(index, e.data.query),
    });
  };
}
