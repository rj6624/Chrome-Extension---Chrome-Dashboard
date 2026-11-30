import MiniSearch from "minisearch";
import type { SearchDoc } from "../src/search";
export type { SearchDoc };
type Document = Omit<SearchDoc, "tags"> & { tags: string };
const normalize = (v: string) => v.normalize("NFKD").toLowerCase();
export function buildIndex(docs: SearchDoc[]) {
  const index = new MiniSearch<Document>({
    fields: ["title", "url", "note", "tags", "board", "space"],
    storeFields: ["title"],
    processTerm: normalize,
    searchOptions: {
      boost: { title: 4, tags: 2 },
      prefix: true,
      fuzzy: 0.18,
      combineWith: "AND",
    },
  });
  index.addAll(docs.map((d) => ({ ...d, tags: d.tags.join(" ") })));
  return { index, ids: docs.map((d) => d.id) };
}
export function search(data: ReturnType<typeof buildIndex>, query: string) {
  if (!query.trim()) return data.ids;
  const q = normalize(query.trim());
  return data.index
    .search(query)
    .sort(
      (a, b) =>
        Number(normalize(b.title) === q) - Number(normalize(a.title) === q) ||
        b.score - a.score,
    )
    .map((r) => String(r.id));
}
