import React, { useEffect, useRef, useState } from "react";
import { Bookmark as Mark, X, Layers, Plus, ExternalLink } from "lucide-react";
import {
  blankFields,
  INBOX,
  launchURL,
  type Fields,
  type Board,
  type Space,
} from "@workspace/domain";
import { add, change, read, type Data } from "./db";
import { milestone } from "./usage";
import { accountAction, pricingEnabled } from "./license";
import { configured, portal } from "./config";
import { SelectMenu } from "./SelectMenu";
export function Logo() {
  return (
    <span className="logo" aria-hidden="true">
      <Mark size={22} strokeWidth={2.5} />
    </span>
  );
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="dialog-head">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function BoardPicker({
  boards,
  spaces,
  value,
  onChange,
}: {
  boards: Board[];
  spaces: Space[];
  value: string;
  onChange: (id: string) => void;
}) {
  const options = boards
    .filter((x) => !x.deletedAt)
    .map((b) => ({
      value: b.id,
      label:
        (spaces.find((s) => s.id === b.spaceId)?.name ?? "Workspace") +
        " / " +
        b.name,
    }));
  return (
    <label>
      Destination board
      <SelectMenu
        ariaLabel="Destination board"
        value={value}
        options={options}
        onChange={onChange}
      />
    </label>
  );
}
export function Editor({
  data,
  initial,
  done,
  defaultBoard = INBOX,
  edit,
  initialError = "",
  popupDraft,
}: {
  data: Data;
  initial: Fields;
  done: () => void;
  defaultBoard?: string;
  edit?: { id: string; revision: number };
  initialError?: string;
  popupDraft?: { tagsText?: string; duplicate?: boolean };
}) {
  const [f, setFields] = useState(initial),
    [board, setBoard] = useState(defaultBoard),
    [tag, setTag] = useState(popupDraft?.tagsText ?? initial.tags.join(", ")),
    [error, setError] = useState(initialError),
    [busy, setBusy] = useState(false),
    [copy, setCopy] = useState(popupDraft?.duplicate ?? false);
  async function openAccount(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!popupDraft) return;
    e.preventDefault();
    try {
      await chrome.storage.session.set({
        billingDraft: { fields: f, board, tagsText: tag, duplicate: copy },
      });
      await chrome.tabs.create({ url: portal("/account") });
    } catch {
      setError("Could not open your account. Your draft is still here.");
    }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const val = {
        ...f,
        tags: tag
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean),
      };
      if (edit) await change([edit], { ...val, boardId: board });
      else {
        await add(val, board, "workspace", copy);
        void milestone("first_bookmark_saved").catch(() => {});
      }
      done();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="stack">
      <label>
        Title
        <input
          required
          maxLength={500}
          value={f.title}
          onChange={(e) => setFields({ ...f, title: e.target.value })}
        />
      </label>
      <label>
        URL
        <input
          required
          value={f.url}
          maxLength={8192}
          placeholder="https://example.com"
          onChange={(e) => setFields({ ...f, url: e.target.value })}
        />
      </label>
      <BoardPicker {...data} value={board} onChange={setBoard} />
      <label>
        Tags <small>separated by commas</small>
        <input value={tag} onChange={(e) => setTag(e.target.value)} />
      </label>
      <label>
        Note
        <textarea
          aria-label="Note"
          maxLength={10000}
          rows={3}
          value={f.note}
          onChange={(e) => setFields({ ...f, note: e.target.value })}
        />
      </label>
      {!edit && (
        <label className="check">
          <input
            type="checkbox"
            checked={copy}
            onChange={(e) => setCopy(e.target.checked)}
          />
          Save another copy if this URL already exists
        </label>
      )}
      {error && (
        <div className="notice" role="alert">
          {error}
          {pricingEnabled && (
            <>
              {" "}
              <a
                href={portal("/account")}
                target="_blank"
                rel="noreferrer"
                onClick={openAccount}
              >
                Account and billing
              </a>
            </>
          )}
        </div>
      )}
      <button className="primary" disabled={busy}>
        {busy ? "Saving…" : "Save bookmark"}
      </button>
    </form>
  );
}
export function Activation({ onError }: { onError: (s: string) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <section className="activation">
      <div className="intro">
        <h2>Your links, in one place.</h2>
        <p>
          {configured
            ? "Verify your email to save and organize bookmarks. Your trial ends 72 hours after installation registration, capped by any earlier recorded install time."
            : "This review build opens your local dashboard. Use the development review profile to try editing, or connect a configured account service to activate a trial."}
        </p>
        <button
          className="primary"
          disabled={busy}
          onClick={async () => {
            if (!configured) {
              await chrome.tabs.create({ url: portal("/support") });
              return;
            }
            setBusy(true);
            try {
              await accountAction("activate");
            } catch (e) {
              onError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy
            ? "Waiting for verification…"
            : configured
              ? "Activate workspace"
              : "View review instructions"}{" "}
          <ExternalLink size={14} />
        </button>
        <small>
          No card required · US$1/month after the trial with your approval
        </small>
      </div>
      <div aria-hidden="true" className="paper-art">
        <div className="paper back" />
        <div className="paper middle" />
        <div className="paper front">
          <span className="ribbon" />
          <Layers size={34} />
          <i />
          <i />
          <i />
        </div>
      </div>
    </section>
  );
}
export async function captureCurrent() {
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
  return { ...blankFields(), url: t?.url ?? "", title: t?.title ?? "" };
}
export function TabCapture({
  data,
  done,
}: {
  data: Data;
  done: (s: string) => void;
}) {
  const [choices, setChoices] = useState<chrome.tabs.Tab[]>([]),
    [selected, setSelected] = useState<number[]>([]),
    [board, setBoard] = useState(INBOX),
    [err, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function choose() {
    try {
      if (!(await chrome.permissions.request({ permissions: ["tabs"] })))
        throw Error("Tab access was declined.");
      setChoices(
        (await chrome.tabs.query({ currentWindow: true })).filter(
          (t) => t.url && launchURL(t.url),
        ),
      );
      setSelected([]);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="stack">
      <p>Choose the open pages you want to copy into your workspace.</p>
      <button onClick={() => void choose()}>Preview open tabs</button>
      {choices.map((t) => (
        <label key={t.id} className="check">
          <input
            type="checkbox"
            checked={selected.includes(t.id!)}
            onChange={(e) =>
              setSelected(
                e.target.checked
                  ? [...selected, t.id!]
                  : selected.filter((x) => x !== t.id),
              )
            }
          />
          {t.title || t.url}
        </label>
      ))}
      <BoardPicker {...data} value={board} onChange={setBoard} />
      {err && <p role="alert">{err}</p>}
      <button
        className="primary"
        disabled={!selected.length || busy}
        onClick={async () => {
          setBusy(true);
          try {
            const { importRows } = await import("./db");
            const r = await importRows(
              choices
                .filter((t) => selected.includes(t.id!))
                .map((t) => ({
                  ...blankFields(),
                  title: t.title || t.url!,
                  url: t.url!,
                })),
              board,
              "workspace",
              false,
            );
            done(r.saved + " saved · " + r.skipped + " duplicates skipped");
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Plus size={16} />
        Save selected ({selected.length})
      </button>
    </div>
  );
}
export function Popup() {
  const [data, setData] = useState<Data>(),
    [init, setInitialFields] = useState<Fields>(),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false),
    [draft, setDraft] = useState<{
      fields: Fields;
      board: string;
      tagsText: string;
      duplicate: boolean;
    }>();
  useEffect(() => {
    const savedTheme = localStorage.getItem("workspace-theme");
    const initialTheme =
      savedTheme === "light" || savedTheme === "dark" ? savedTheme : "dark";
    document.documentElement.dataset.theme = initialTheme;
    (async () => {
      const d = await read();
      setData(d);
      const prefTheme = d.preferences.theme;
      if (prefTheme === "light" || prefTheme === "dark") {
        document.documentElement.dataset.theme = prefTheme;
      }
      document.documentElement.dataset.accent = d.preferences.accent;
      if (location.search) {
        const { pendingSave } = await chrome.storage.session.get("pendingSave");
        if (pendingSave) {
          setInitialFields({
            ...blankFields(),
            url: pendingSave.url,
            title: pendingSave.title,
          });
          setError(pendingSave.error);
          return;
        }
      }
      const { billingDraft } = await chrome.storage.session.get("billingDraft");
      if (billingDraft) {
        setDraft(billingDraft);
        setInitialFields(billingDraft.fields);
      } else {
        setInitialFields(await captureCurrent());
      }
    })().catch((e) => setError(e.message));
  }, []);
  return (
    <main className="popup">
      <div className="brand">
        <Logo />
        <b>Bookmark Workspace</b>
      </div>
      <h1>Save bookmark</h1>
      {saved ? (
        <p role="status">Bookmark saved on this browser.</p>
      ) : data && init ? (
        <>
          {draft && (
            <div className="notice" role="status">
              Resumed your unsaved bookmark.{" "}
              <button
                onClick={async () => {
                  await chrome.storage.session.remove("billingDraft");
                  const current = await captureCurrent();
                  setInitialFields(current);
                  setError("");
                  setDraft(undefined);
                }}
              >
                Discard draft
              </button>
            </div>
          )}
          <Editor
            key={draft ? "resumed" : "current"}
            data={data}
            initial={init}
            initialError={error}
            defaultBoard={draft?.board}
            popupDraft={draft ?? {}}
            done={() => {
              setSaved(true);
              void chrome.storage.session.remove(
                location.search ? "pendingSave" : "billingDraft",
              );
              setTimeout(() => window.close(), 900);
            }}
          />
        </>
      ) : (
        <p>{error || "Loading current page…"}</p>
      )}
      <footer>
        <a href={chrome.runtime.getURL("newtab.html")} target="_blank">
          Open workspace
        </a>
      </footer>
    </main>
  );
}
