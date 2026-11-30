export interface SearchDoc {
  id: string;
  title: string;
  url: string;
  note: string;
  tags: string[];
  board: string;
  space: string;
  source: "Chrome" | "Workspace";
  favorite: boolean;
}
const lower = (s: string) => s.normalize("NFKD").toLowerCase();
export function buildIndex(docs: SearchDoc[]) {
  return docs.map((d) => ({
    id: d.id,
    title: lower(d.title),
    text: lower([d.url, d.note, ...d.tags, d.space, d.board].join(" ")),
    words: lower(d.title).split(/[^\p{L}\p{N}]+/u),
  }));
}
function near(a: string, b: string) {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0,
    j = 0,
    d = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++d > 1) return false;
    if (a.length >= b.length) i++;
    if (b.length >= a.length) j++;
  }
  return d + a.length - i + b.length - j <= 1;
}
export function search(index: ReturnType<typeof buildIndex>, query: string) {
  const q = lower(query.trim()),
    terms = q.split(/\s+/);
  if (!q) return index.map((d) => d.id);
  const scored: { id: string; score: number }[] = [];
  for (const d of index) {
    let score = d.title === q ? 1000 : 0,
      match = true;
    for (const t of terms) {
      if (d.title.startsWith(t)) score += 40;
      else if (d.title.includes(t)) score += 20;
      else if (d.text.includes(t)) score += 8;
      else if (d.words.some((w) => near(w, t))) score++;
      else {
        match = false;
        break;
      }
    }
    if (match) scored.push({ id: d.id, score });
  }
  return scored.sort((a, b) => b.score - a.score).map((x) => x.id);
}
