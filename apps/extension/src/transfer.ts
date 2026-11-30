import { parse } from "parse5";
import {
  fields,
  blankFields,
  backupSchema,
  launchURL,
  type Fields,
  type Backup,
} from "@workspace/domain";
export const FILE_CAP = 25 * 1024 * 1024;
type Node = {
  nodeName: string;
  tagName?: string;
  value?: string;
  attrs?: { name: string; value: string }[];
  childNodes?: Node[];
};
export function parseHTML(raw: string): Fields[] {
  const root = parse(raw) as Node,
    list: Fields[] = [];
  const stack: [Node, number][] = [[root, 0]];
  while (stack.length) {
    const [n, depth] = stack.pop()!;
    if (depth > 128) throw Error("Folder nesting exceeds 128 levels");
    if (n.tagName === "a") {
      const url =
        n.attrs?.find((a) => a.name === "href")?.value ??
        n.attrs?.find((a) => a.name === "data-original-url")?.value;
      if (url) {
        const text = (v: Node): string =>
          v.value ?? v.childNodes?.map(text).join("") ?? "";
        const name = text(n).trim() || url;
        list.push(fields.parse({ ...blankFields(), url, title: name }));
        if (list.length > 100000) throw Error("Import exceeds 100,000 records");
      }
    }
    if (n.tagName !== "script" && n.tagName !== "style")
      for (const c of [...(n.childNodes ?? [])].reverse())
        stack.push([c, depth + 1]);
  }
  return list;
}
export async function readPreview(
  file: File,
): Promise<{ backup?: Backup; rows: Fields[]; unsupported: number }> {
  if (file.size > FILE_CAP) throw Error("Choose a file smaller than 25 MiB");
  const raw = await file.text();
  const backup = raw.trimStart().startsWith("{")
    ? backupSchema.parse(JSON.parse(raw))
    : undefined;
  const rows = backup?.bookmarks ?? parseHTML(raw);
  if (!backup && !rows.length) throw Error("No bookmark links found");
  return {
    rows,
    backup,
    unsupported: rows.filter((r) => !launchURL(r.url)).length,
  };
}
export function previewFile(
  file: File,
  signal?: AbortSignal,
): Promise<Awaited<ReturnType<typeof readPreview>>> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(Error("Preview cancelled"));
      return;
    }
    if (file.size > FILE_CAP) {
      reject(Error("Choose a file smaller than 25 MiB"));
      return;
    }
    const worker = new Worker("preview.worker.js");
    const stop = () => {
      worker.terminate();
      signal?.removeEventListener("abort", abort);
    };
    const abort = () => {
      stop();
      reject(Error("Preview cancelled"));
    };
    signal?.addEventListener("abort", abort, { once: true });
    worker.onmessage = (e) => {
      stop();
      if (e.data.error) reject(Error(e.data.error));
      else resolve(e.data.value);
    };
    worker.onerror = () => {
      stop();
      reject(Error("Could not read the import file"));
    };
    worker.postMessage(file);
  });
}
const escape = (v: string) =>
  v
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function toHTML(b: Backup) {
  return [
    "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    "<TITLE>Bookmark Workspace</TITLE>",
    "<H1>Bookmark Workspace</H1>",
    "<DL><p>",
    ...b.spaces.flatMap((s) => [
      "<DT><H3>" + escape(s.name) + "</H3>",
      "<DL><p>",
      ...b.boards
        .filter((d) => d.spaceId === s.id)
        .flatMap((d) => [
          "<DT><H3>" + escape(d.name) + "</H3>",
          "<DL><p>",
          ...b.bookmarks
            .filter((r) => r.boardId === d.id && !r.deletedAt)
            .map((r) =>
              launchURL(r.url)
                ? '<DT><A HREF="' +
                  escape(r.url) +
                  '">' +
                  escape(r.title) +
                  "</A>"
                : '<DT><A DATA-ORIGINAL-URL="' +
                  escape(r.url) +
                  '">' +
                  escape(r.title) +
                  "</A>",
            ),
          "</DL><p>",
        ]),
      "</DL><p>",
    ]),
    "</DL><p>",
  ].join("\n");
}
export function download(
  name: string,
  body: string,
  type = "application/json",
) {
  const u = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 3000);
}
