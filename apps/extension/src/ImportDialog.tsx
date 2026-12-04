import React, { useEffect, useRef, useState } from "react";
import {
  INBOX,
  blankFields,
  launchURL,
  type Backup,
  type Fields,
} from "@workspace/domain";
import { restore, importRows, exportData, type Data } from "./db";
import { previewFile, toHTML, download } from "./transfer";
import { BoardPicker } from "./ui";
import { SelectMenu } from "./SelectMenu";
import { type NativeRow, type NativeFolder } from "./native";
export async function exportFile(format: "html" | "json", ids?: Set<string>) {
  const b = await exportData();
  if (ids) b.bookmarks = b.bookmarks.filter((r) => ids.has(r.id));
  download(
    "bookmark-workspace." + format,
    format === "html" ? toHTML(b) : JSON.stringify(b, null, 2),
    format === "html" ? "text/html" : "application/json",
  );
}
export function Transfer({
  data,
  native,
  folders,
  request,
  done,
}: {
  data: Data;
  native: NativeRow[];
  folders: NativeFolder[];
  request: () => Promise<void>;
  done: (s: string) => void;
}) {
  const [previewing, setPreviewing] = useState(false);
  const [kind, setSourceKind] = useState("file"),
    [preview, setPreview] = useState<{
      backup?: Backup;
      rows: Fields[];
      unsupported: number;
    }>(),
    [board, setBoard] = useState(INBOX),
    [folder, setFolder] = useState(""),
    [dups, setKeepDuplicates] = useState(false),
    [replace, setReplace] = useState(false),
    [confirmed, setConfirmed] = useState(false),
    [err, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const abort = useRef<AbortController>(),
    reading = useRef<AbortController>();
  useEffect(
    () => () => {
      abort.current?.abort();
      reading.current?.abort();
    },
    [],
  );
  const rows =
    kind === "chrome"
      ? native
          .filter((n) => !folder || n.ancestors.includes(folder))
          .map((n) => ({ ...blankFields(), title: n.title, url: n.url }))
      : preview?.rows;
  const existing = new Set(
    data.bookmarks
      .filter((x) => !x.deletedAt && x.boardId === board)
      .map((x) => launchURL(x.url) ?? x.url),
  );
  let duplicates = 0;
  for (const r of rows ?? []) {
    const key = launchURL(r.url) ?? r.url;
    if (existing.has(key)) duplicates++;
    existing.add(key);
  }
  return (
    <div className="stack">
      <p>
        Imports create local copies. Editing a copy leaves the original Chrome
        bookmark intact.
      </p>
      <label>
        Source
        <SelectMenu
          ariaLabel="Source"
          disabled={busy}
          value={kind}
          options={[
            { value: "file", label: "Bookmark HTML or workspace JSON" },
            { value: "chrome", label: "Chrome bookmarks" },
          ]}
          onChange={(next) => {
            reading.current?.abort();
            setSourceKind(next);
            setPreview(undefined);
            setReplace(false);
            setConfirmed(false);
          }}
        />
      </label>
      {kind === "file" ? (
        <label>
          Choose file · up to 25 MiB
          <input
            type="file"
            accept=".html,.htm,.json"
            disabled={busy}
            onChange={async (e) => {
              setPreview(undefined);
              setError("");
              setReplace(false);
              setConfirmed(false);
              const f = e.target.files?.[0];
              reading.current?.abort();
              const controller = new AbortController();
              reading.current = controller;
              if (f) {
                setPreviewing(true);
                try {
                  const value = await previewFile(f, controller.signal);
                  if (!controller.signal.aborted) setPreview(value);
                } catch (e) {
                  if (!controller.signal.aborted)
                    setError((e as Error).message);
                } finally {
                  if (reading.current === controller) setPreviewing(false);
                }
              }
            }}
          />
        </label>
      ) : (
        <>
          <button onClick={() => request().catch((e) => setError(e.message))}>
            Allow Chrome bookmark access
          </button>
          <label>
            Folder
            <SelectMenu
              ariaLabel="Folder"
              value={folder}
              options={[
                { value: "", label: "All folders" },
                ...folders.map((f) => ({ value: f.id, label: f.path })),
              ]}
              onChange={setFolder}
            />
          </label>
        </>
      )}
      {previewing && (
        <button onClick={() => reading.current?.abort()}>
          Cancel file preview
        </button>
      )}
      {rows && (
        <>
          <div className="notice">
            <b>
              {rows.length} {rows.length === 1 ? "entry" : "entries"} in preview
            </b>
            <br />
            {preview?.backup
              ? "JSON restores space and board relationships."
              : duplicates +
                " matching URLs in the selected board or file."}{" "}
            {rows.filter((x) => !launchURL(x.url)).length} unsupported links
            will be kept for export.
          </div>
          {!preview?.backup && (
            <BoardPicker {...data} value={board} onChange={setBoard} />
          )}
          {preview?.backup && (
            <label>
              Restore mode
              <SelectMenu
                ariaLabel="Restore mode"
                value={replace ? "replace" : "merge"}
                options={[
                  { value: "merge", label: "Merge into this profile" },
                  { value: "replace", label: "Replace this workspace" },
                ]}
                onChange={(next) => {
                  setReplace(next === "replace");
                  setConfirmed(false);
                }}
              />
            </label>
          )}
          {replace ? (
            <label className="check">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              I understand this replaces all workspace items. A local recovery
              snapshot is saved first.
            </label>
          ) : (
            <label className="check">
              <input
                type="checkbox"
                checked={dups}
                onChange={(e) => setKeepDuplicates(e.target.checked)}
              />
              Keep duplicate copies
            </label>
          )}
          <button
            className="primary"
            disabled={
              busy ||
              (!confirmed && replace) ||
              (!rows.length && !preview?.backup)
            }
            onClick={async () => {
              setBusy(true);
              setError("");
              abort.current = new AbortController();
              try {
                const r = preview?.backup
                  ? await restore(
                      preview.backup,
                      replace,
                      dups ? "copy" : "skip",
                      abort.current.signal,
                    )
                  : await importRows(
                      rows,
                      board,
                      kind === "chrome" ? "chrome" : "html",
                      dups,
                      abort.current.signal,
                    );
                done(r.saved + " imported · " + r.skipped + " skipped");
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Importing…" : "Confirm import"}
          </button>
          {busy && (
            <button onClick={() => abort.current?.abort()}>
              Cancel import
            </button>
          )}
        </>
      )}
      {err && <p role="alert">{err}</p>}
    </div>
  );
}
