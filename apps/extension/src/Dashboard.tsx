import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowDownToLine,
  ArrowUp,
  ArrowUpRight,
  Bookmark as Mark,
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  FolderInput,
  FolderPlus,
  Grid2X2,
  Layers,
  List,
  LockKeyhole,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from "lucide-react";
import {
  INBOX,
  HOME,
  defaults,
  blankFields,
  launchURL,
  type Bookmark,
  type Board,
  type Fields,
  type Space,
} from "@workspace/domain";
import { downloadRecovery } from "./recovery";
import { DragItem, DragSurface, nativeDrag } from "./drag";
import * as db from "./db";
import {
  accessState,
  accountAction,
  pricingEnabled,
  requireAccess,
} from "./license";
import { Activation, Modal, Editor, TabCapture, BoardPicker } from "./ui";
import { Transfer, exportFile } from "./ImportDialog";
import { Settings } from "./Settings";
import { useNative, type NativeRow } from "./native";
import { portal } from "./config";
import { WorkspaceBar } from "./WorkspaceBar";
import { BoardPanel } from "./BoardPanel";
import { resolveBoardGrid, type GridCell } from "./board-grid";
import { SiteMark } from "./SiteMark";
import { StylePicker } from "./StylePicker";
import { MoreWallpapersModal } from "./MoreWallpapersModal";
import { OnboardingModal, GuidedTour } from "./OnboardingGuide";
import { SelectMenu } from "./SelectMenu";
import {
  FocusDock,
  formatClock,
  MODE_LABEL,
  persistFocusWidgets,
  readInitialFocusWidgets,
  syncFocusWidgetsFromStorage,
  usePomodoroTimer,
  type FocusWidgetId,
  type FocusWidgetsState,
} from "./FocusDock";
import {
  DEFAULT_WALLPAPER,
  loadSavedWallpapers,
  removeSavedWallpaper,
  resolveWallpaper,
  type SavedWallpaper,
  type WallpaperMode,
  type WallpaperPreset,
} from "./wallpapers";
import { milestone } from "./usage";
type Row = Bookmark & { path?: string; folder?: string };
type Dialog =
  | "edit"
  | "space"
  | "board"
  | "delete-space"
  | "delete-board"
  | "import"
  | "capture"
  | "move"
  | "tag"
  | "launch"
  | "purge"
  | null;
export default function Dashboard({ options = false }: { options?: boolean }) {
  const [data, setData] = useState<db.Data>(),
    [page, setPage] = useState<string>(options ? "settings" : HOME),
    [label, setLabel] = useState("Checking access…"),
    [writable, setWritable] = useState(false),
    [msg, setMessage] = useState(""),
    [q, setQuery] = useState(""),
    [ids, setResultIds] = useState<string[]>([]),
    [sel, setSelectedIds] = useState<string[]>([]),
    [dialog, setDialog] = useState<Dialog>(null),
    [targetSpace, setTargetSpace] = useState<Space | null>(null),
    [targetBoard, setTargetBoard] = useState<Board | null>(null),
    [targetCell, setTargetCell] = useState<GridCell | null>(null),
    [draggingBoardId, setDraggingBoardId] = useState(""),
    [dropCellKey, setDropCellKey] = useState(""),
    [edit, setEdit] = useState<Row>(),
    [group, setBoardId] = useState(INBOX),
    [name, setName] = useState(""),
    [chosen, setActionRows] = useState<Row[]>([]),
    [filter, setFilter] = useState(false),
    [source, setSourceFilter] = useState("all"),
    [tag, setTag] = useState(""),
    [boardFilter, setBoardFilter] = useState(""),
    [spaceFilter, setSpaceFilter] = useState(""),
    [starOnly, setStarOnly] = useState(false),
    [limit, setLimit] = useState(80),
    [navOpen, setNavOpen] = useState(false),
    [searchOpen, setSearchOpen] = useState(false),
    [widgets, setWidgets] = useState<FocusWidgetsState>(readInitialFocusWidgets),
    [privateView, setPrivateView] = useState(() => localStorage.getItem("workspace-privacy") === "on"),
    [localTheme, setLocalTheme] = useState<WallpaperMode>(() => {
      const saved = localStorage.getItem("workspace-theme");
      return saved === "light" || saved === "dark" ? saved : "dark";
    }),
    [wallpaper, setWallpaper] = useState<string>(() => {
      const mode = localStorage.getItem("workspace-theme") === "light" ? "light" : "dark";
      return localStorage.getItem("workspace-wallpaper-" + mode) ?? DEFAULT_WALLPAPER[mode];
    }),
    [winWidth, setWinWidth] = useState<number>(() =>
      typeof window === "undefined" ? 1280 : window.innerWidth,
    ),
    [systemDark, setSystemDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches),
    [boardLimits, setBoardLimits] = useState<Record<string, number>>({}),
    [closedFolders, setClosedFolders] = useState<string[]>([]),
    [undo, setUndoRows] = useState<Bookmark[]>([]),
    [menu, setMenu] = useState(""),
    [savedWallpapers, setSavedWallpapers] = useState<SavedWallpaper[]>([]),
    [galleryOpen, setGalleryOpen] = useState(false),
    [showWelcome, setShowWelcome] = useState(false),
    [tourStep, setTourStep] = useState<number | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const native = useNative(),
    pomodoro = usePomodoroTimer(),
    input = useRef<HTMLInputElement>(null),
    worker = useRef<Worker>(),
    seq = useRef(0),
    drag = useRef<Row>(),
    draggedBoard = useRef<Board>(),
    editRows = useRef<db.Change[]>([]);
  useEffect(() => {
    let live = true,
      ticket = 0;
    const reload = async () => {
      const i = ++ticket;
      try {
        const d = await db.read();
        if (live && i === ticket) setData(d);
      } catch (e) {
        if (live) setMessage((e as Error).message);
      }
    };
    const refresh = () =>
      accessState()
        .then((s) => {
          if (live) {
            setLabel(s.label);
            setWritable(s.writable);
          }
        })
        .catch((e) => setMessage(e.message));
    void reload();
    void refresh();
    const syncWallpapers = () => {
      void loadSavedWallpapers().then((list) => {
        if (live) setSavedWallpapers(list);
      });
    };
    const syncWidgets = () => {
      void syncFocusWidgetsFromStorage().then((saved) => {
        if (live && saved) setWidgets(saved);
      });
    };
    syncWallpapers();
    syncWidgets();
    if (pricingEnabled) void accountAction("initialize").catch(() => {});
    const off = db.onChange(reload);
    const onChromeStorage = () => {
      refresh();
      syncWallpapers();
      syncWidgets();
    };
    chrome.storage.onChanged.addListener(onChromeStorage);
    const timer = setInterval(refresh, 30000);
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setPage(p => p === "settings" ? HOME : p);
        setSearchOpen(true);
        requestAnimationFrame(() => input.current?.focus());
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      live = false;
      clearInterval(timer);
      off();
      chrome.storage.onChanged.removeListener(onChromeStorage);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    const prefTheme = data?.preferences.theme;
    const effective =
      prefTheme === "light" || prefTheme === "dark" ? prefTheme : localTheme;
    document.documentElement.dataset.theme = effective;
    if (data) document.documentElement.dataset.accent = data.preferences.accent;
  }, [data?.preferences, localTheme]);
  useEffect(() => {
    const w = new Worker("search.worker.js");
    worker.current = w;
    w.onmessage = (e) => {
      if (e.data.seq === seq.current) {
        if (
          e.data.built &&
          !performance.getEntriesByName("workspace-index-ready").length
        )
          performance.mark("workspace-index-ready");
        setResultIds(e.data.ids);
      }
    };
    return () => w.terminate();
  }, []);
  const all = useMemo(
    () => [...(data?.bookmarks ?? []), ...native.rows] as Row[],
    [data, native.rows],
  );
  const docs = useMemo(() => {
    const boards = new Map(data?.boards.map((b) => [b.id, b])),
      spaces = new Map(data?.spaces.map((s) => [s.id, s.name]));
    return all.map((r) => {
      const b = boards.get(r.boardId);
      return {
        ...r,
        board: r.path ?? b?.name ?? "",
        space: b ? (spaces.get(b.spaceId) ?? "") : "Chrome",
        source: r.path !== undefined ? "Chrome" : "Workspace",
      };
    });
  }, [all, data]);
  useLayoutEffect(() => {
    if (data && !performance.getEntriesByName("workspace-content-ready").length)
      performance.mark("workspace-content-ready");
  }, [data]);
  useLayoutEffect(() => {
    if (performance.getEntriesByName("workspace-search-input").length) {
      performance.clearMeasures("workspace-search-render");
      performance.measure("workspace-search-render", "workspace-search-input");
    }
  }, [ids]);
  const usedSearch = useRef(false);
  useEffect(() => {
    if (q.trim() && !usedSearch.current) {
      usedSearch.current = true;
      void milestone("search_used").catch(() => {});
    }
  }, [q]);
  const lastDocs = useRef<typeof docs>();
  useEffect(() => {
    if (!data) return;
    worker.current?.postMessage({
      docs: lastDocs.current === docs ? undefined : docs,
      query: q,
      seq: ++seq.current,
    });
    lastDocs.current = docs;
    setLimit(80);
  }, [docs, q]);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const change = () => setSystemDark(media.matches);
    const resize = () => setWinWidth(window.innerWidth);
    media.addEventListener("change", change);
    window.addEventListener("resize", resize);
    const updatePrivacy = () => setPrivateView(localStorage.getItem("workspace-privacy") === "on");
    window.addEventListener("storage", updatePrivacy);
    return () => {
      media.removeEventListener("change", change);
      window.removeEventListener("resize", resize);
      window.removeEventListener("storage", updatePrivacy);
    };
  }, []);
  useEffect(() => {
    if (!menu) return;
    const dismiss = (e: PointerEvent) => {
      if (!(e.target instanceof Element && e.target.closest(".menu, .menu-anchor, .card-controls, [aria-label='More tools']"))) setMenu("");
    };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(""); };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", dismiss); document.removeEventListener("keydown", escape); };
  }, [menu]);
  function go(p: string) {
    setPage(p);
    setSearchOpen(false);
    setFilter(false);
    setBoardLimits({});
    setQuery("");
    setSelectedIds([]);
    setSourceFilter("all");
    setTag("");
    setBoardFilter("");
    setSpaceFilter("");
    setStarOnly(false);
    setLimit(80);
    setNavOpen(false);
    setMenu("");
  }
  function open(
    d: Dialog,
    rows: Row[] = [],
    id = INBOX,
    space?: Space,
    board?: Board,
    cell?: GridCell,
  ) {
    setNavOpen(false);
    setEdit(undefined);
    setActionRows(rows);
    editRows.current = rows.map((r) => ({ id: r.id, revision: r.revision }));
    setBoardId(id);
    setTargetSpace(space ?? null);
    setTargetBoard(board ?? null);
    setTargetCell(cell ?? null);
    setName("");
    setError("");
    setDialog(d);
    setMenu("");
  }
  function close() {
    setDialog(null);
    setTargetSpace(null);
    setTargetBoard(null);
    setTargetCell(null);
    setError("");
  }
  const report = (s: string) => setMessage(s);
  async function run(f: () => Promise<unknown>, success?: string) {
    try {
      await f();
      if (success) setMessage(success);
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  async function submit(f: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError("");
    try {
      await f();
      setMessage(success);
      close();
      setSelectedIds([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function trash(rows: Row[]) {
    await db.change(rows, { deletedAt: Date.now() });
    setUndoRows(rows.map((r) => ({ ...r, revision: r.revision + 1 })));
    setSelectedIds([]);
    setMenu("");
    setMessage(rows.length + " moved to Trash");
  }
  useEffect(() => {
    if (!undo.length) return;
    const t = setTimeout(() => setUndoRows([]), 12000);
    return () => clearTimeout(t);
  }, [undo]);
  const find = data?.spaces.find((s) => s.id === page);
  const heading = q
    ? "Search results"
    : page === HOME ? "Main" : (find?.name ??
      {
        inbox: "Inbox",
        favorites: "Favorites",
        recent: "Recent",
        native: "Chrome bookmarks",
        trash: "Trash",
        settings: "Settings",
      }[page] ??
      "Workspace");
  const ranked = useMemo(() => new Map(ids.map((id, i) => [id, i])), [ids]);
  const boardSpaces = useMemo(
    () => new Map(data?.boards.map((b) => [b.id, b.spaceId])),
    [data],
  );
  const filtered = useMemo(
    () =>
      all
        .filter((r) => {
          if ((page === "trash") !== !!r.deletedAt) return false;
          const isNative = r.path !== undefined;
          if (!(q || filter)) {
            if (
              (page === "native" && !isNative) ||
              (page !== "native" && isNative)
            )
              return false;
            if (
              (page === "inbox" && r.boardId !== INBOX) ||
              (page === "favorites" && !r.favorite) ||
              (find &&
                boardSpaces.get(r.boardId) !== find.id)
            )
              return false;
          }
          if (q && !ranked.has(r.id)) return false;
          return (
            (!starOnly || r.favorite) &&
            (!spaceFilter || boardSpaces.get(r.boardId) === spaceFilter) &&
            (!tag || r.tags.includes(tag)) &&
            (!boardFilter || r.boardId === boardFilter) &&
            (source === "all" || (source === "Chrome") === isNative)
          );
        })
        .sort((a, b) =>
          q
            ? ranked.get(a.id)! - ranked.get(b.id)!
            : page === "recent"
              ? b.updatedAt - a.updatedAt
              : db.order(a, b),
        ),
    [
      all,
      page,
      q,
      ranked,
      filter,
      find,
      tag,
      source,
      boardFilter,
      starOnly,
      spaceFilter,
      boardSpaces,
      data,
    ],
  );
  const canvas = !!find && !q && !filter;
  const anyWidgetOpen = widgets.pomodoro || widgets.notes || widgets.tasks;
  const showFocusDock = canvas && !q && anyWidgetOpen;
  const boardAreaWidth =
    winWidth - (showFocusDock && winWidth >= 960 ? 296 : 0);
  const maxCols =
    boardAreaWidth < 560
      ? 1
      : boardAreaWidth < 800
        ? 2
        : boardAreaWidth < 1020
          ? 3
          : boardAreaWidth < 1220
            ? 4
            : 5;
  useEffect(() => {
    document.title = pomodoro.state.running
      ? formatClock(pomodoro.displayMs) +
        " · " +
        MODE_LABEL[pomodoro.state.mode] +
        " — Bookmark Workspace"
      : "Bookmark Workspace";
  }, [pomodoro.state.running, pomodoro.state.mode, pomodoro.displayMs]);
  const updateWidgets = (
    updater: (prev: FocusWidgetsState) => FocusWidgetsState,
  ) => {
    setWidgets((prev) => {
      const next = updater(prev);
      persistFocusWidgets(next);
      return next;
    });
  };
  const toggleWidget = (id: FocusWidgetId) => {
    setNavOpen(false);
    if (!find || q) {
      go(HOME);
      updateWidgets((prev) => ({ ...prev, [id]: true }));
      return;
    }
    updateWidgets((prev) => ({ ...prev, [id]: !prev[id] }));
  };
  const closeWidget = (id: FocusWidgetId) => {
    updateWidgets((prev) => ({ ...prev, [id]: false }));
  };
  const shown = canvas ? filtered : filtered.slice(0, limit),
    selected = filtered.filter((r) => sel.includes(r.id)),
    prefs = data?.preferences ?? defaults;
  const groups = new Map<string, Row[]>();
  for (const row of shown) {
    const k =
      q || page === "recent"
        ? "results"
        : row.folder
          ? "native:" + row.folder
          : row.boardId;
    const g = groups.get(k) ?? [];
    g.push(row);
    groups.set(k, g);
  }
  if (page === "native" && native.granted && !q && !filter)
    for (const folder of native.folders)
      if (!groups.has("native:" + folder.id))
        groups.set("native:" + folder.id, []);
  if (find && !q && !filter)
    for (const b of data?.boards ?? [])
      if (b.spaceId === find.id && !groups.has(b.id)) groups.set(b.id, []);
  const orderedGroups =
    find && !q && !filter
      ? data!.boards
          .filter((b) => b.spaceId === find.id && !b.deletedAt)
          .sort(db.order)
          .map((b) => [b.id, groups.get(b.id) ?? []] as [string, Row[]])
      : Array.from(groups);
  function moveLink(from: string, to: string) {
    const item = data?.bookmarks.find(r => r.id === from && !r.deletedAt);
    if (!item) return;
    if (to.startsWith("board:")) {
      const boardId = to.slice(6);
      if (item.boardId !== boardId) void run(() => db.change([item], { boardId }), "Bookmark moved");
    } else {
      const before = data?.bookmarks.find(r => r.id === to && !r.deletedAt);
      if (before && from !== to) void run(() => db.reorder(item, before));
    }
  }
  function actions(rows: Row[], act: Dialog) {
    open(act, rows, rows[0]?.boardId ?? INBOX);
  }
  const card = (r: Row) => {
    const nativeRow = r.path !== undefined,
      url = launchURL(r.url),
      domain = url ? new URL(url).hostname : "Unsupported URL";
    return (
      <DragItem
        key={r.id}
        id={r.id}
        enabled={writable && !nativeRow && !r.deletedAt}
      >
        <article
          className={"card " + (sel.includes(r.id) ? "selected" : "")}
          key={r.id}
          draggable={nativeDrag && !nativeRow && writable && !r.deletedAt}
          onDragStart={(e) => {
            e.stopPropagation();
            if (nativeDrag && !nativeRow && writable) {
              drag.current = r;
              if (e.dataTransfer) {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", "workspace-card");
              }
            }
          }}
          onDragEnd={() => { drag.current = undefined; }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (drag.current && !nativeRow && !r.deletedAt) {
              e.stopPropagation();
              moveLink(drag.current.id, r.id);
              drag.current = undefined;
            }
          }}
        >
          <div className="card-top">
            <SiteMark domain={domain} url={url ?? undefined} />
            <div className="card-controls">
              {!nativeRow && (
                <input
                  type="checkbox"
                  aria-label={"Select " + r.title}
                  checked={sel.includes(r.id)}
                  onChange={(e) =>
                    setSelectedIds(
                      e.target.checked
                        ? [...sel, r.id]
                        : sel.filter((s) => s !== r.id),
                    )
                  }
                />
              )}
              <button
                title={"Actions for " + r.title}
                aria-label={"Actions for " + r.title}
                onClick={() => setMenu(menu === r.id ? "" : r.id)}
              >
                <MoreHorizontal size={18} />
              </button>
            </div>
          </div>
          <div className="card-body min-w-0">
            {url ? (
              <a className="card-link" href={url} rel="noreferrer" title={privateView ? undefined : [r.title, domain, r.note, r.tags.join(", ")].filter(Boolean).join("\n")}>
                {r.title}
              </a>
            ) : (
              <strong>{r.title}</strong>
            )}
            <small>
              {domain}
              {q || filter ? " · " + (nativeRow ? "Chrome" : "Workspace") : ""}
            </small>
            {r.note && <p>{r.note}</p>}
            {r.tags.length > 0 && (
              <div className="tags">
                {r.tags.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
            )}
          </div>
          {r.favorite && (
            <Star className="favorite-mark" size={13} fill="currentColor" />
          )}
          {menu === r.id && (
            <div
              className="menu"
              onKeyDown={(e) => {
                if (e.key === "Escape") setMenu("");
              }}
            >
              {url && (
                <a href={url} target="_blank" rel="noreferrer">
                  <ExternalLink size={15} />
                  Open in new tab
                </a>
              )}
              <button
                type="button"
                onClick={() =>
                  void run(async () => {
                    await navigator.clipboard.writeText(r.url);
                    setMenu("");
                  }, "URL copied")
                }
              >
                <Copy size={15} />
                Copy URL
              </button>
              {nativeRow ? (
                <button
                  type="button"
                  onClick={() =>
                    void chrome.tabs.create({ url: "chrome://bookmarks/" })
                  }
                >
                  <Layers size={15} />
                  Open Chrome manager
                </button>
              ) : r.deletedAt ? (
                <>
                  <hr />
                  <button
                    type="button"
                    onClick={() =>
                      void run(
                        () => db.change([r], { deletedAt: null }),
                        "Restored",
                      )
                    }
                  >
                    <RotateCcw size={15} />
                    Restore
                  </button>
                  <button
                    type="button"
                    className="menu-danger"
                    onClick={() => actions([r], "purge")}
                  >
                    <Trash2 size={15} />
                    Delete permanently
                  </button>
                </>
              ) : (
                <>
                  <hr />
                  <button
                    type="button"
                    onClick={() => {
                      open("edit", [r], r.boardId);
                      setEdit(r);
                    }}
                  >
                    <Pencil size={15} />
                    Edit bookmark
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void run(async () => {
                        await db.change([r], { favorite: !r.favorite });
                        setMenu("");
                      })
                    }
                  >
                    <Star size={15} />
                    {r.favorite ? "Remove favorite" : "Favorite"}
                  </button>
                  <button type="button" onClick={() => actions([r], "move")}>
                    <FolderInput size={15} />
                    Move to board
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void run(
                        () =>
                          db.add(
                            {
                              title: r.title,
                              url: r.url,
                              note: r.note,
                              tags: r.tags,
                              favorite: r.favorite,
                            },
                            r.boardId,
                            "workspace",
                            true,
                          ),
                        "Copy saved",
                      )
                    }
                  >
                    <Copy size={15} />
                    Duplicate
                  </button>
                  {filtered.indexOf(r) > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        void run(
                          () =>
                            db.reorder(r, filtered[filtered.indexOf(r) - 1]),
                          "Position updated",
                        )
                      }
                    >
                      <ArrowUp size={15} />
                      Move before previous
                    </button>
                  )}
                  <hr />
                  <button
                    type="button"
                    className="menu-danger"
                    onClick={() => void run(() => trash([r]))}
                  >
                    <Trash2 size={15} />
                    Move to Trash
                  </button>
                </>
              )}
            </div>
          )}
        </article>
      </DragItem>
    );
  };
  const dark =
    prefs.theme === "dark" ||
    (prefs.theme === "system" && localTheme === "dark");
  const activeMode: WallpaperMode = dark ? "dark" : "light";
  const resolvedWallpaper = resolveWallpaper(
    localStorage.getItem("workspace-wallpaper-" + activeMode) ?? wallpaper,
    activeMode,
    savedWallpapers,
  );
  const activeWallpaper = resolvedWallpaper.id;
  const switchMode = (mode: WallpaperMode, persist = true) => {
    localStorage.setItem("workspace-theme", mode);
    setLocalTheme(mode);
    setWallpaper(
      localStorage.getItem("workspace-wallpaper-" + mode) ??
        DEFAULT_WALLPAPER[mode],
    );
    if (persist && writable) void run(() => db.prefs({ theme: mode }));
  };
  const selectWallpaper = (id: string, targetMode: WallpaperMode = activeMode) => {
    localStorage.setItem("workspace-wallpaper-" + targetMode, id);
    if (targetMode !== activeMode) {
      localStorage.setItem("workspace-theme", targetMode);
      setLocalTheme(targetMode);
      if (writable) void run(() => db.prefs({ theme: targetMode }));
    }
    setWallpaper(id);
  };
  const handleGallerySelect = (list: SavedWallpaper[], preset: WallpaperPreset) => {
    setSavedWallpapers(list);
    selectWallpaper(preset.id, preset.mode);
    setMessage("Wallpaper applied");
  };
  const handleRemoveSaved = async (id: string) => {
    const next = await removeSavedWallpaper(id);
    setSavedWallpapers(next);
    if (activeWallpaper === id) {
      selectWallpaper(DEFAULT_WALLPAPER[activeMode], activeMode);
    }
  };
  const checkedWelcome = useRef(false);
  const prevBookmarkCount = useRef(0);
  useEffect(() => {
    if (!data) return;
    const count = data.bookmarks.length;
    if (dialog || (prevBookmarkCount.current === 0 && count > 0)) {
      if (showWelcome) setShowWelcome(false);
      localStorage.setItem("workspace-onboarded", "1");
      checkedWelcome.current = true;
    } else if (
      !checkedWelcome.current &&
      !options &&
      page === HOME &&
      count === 0 &&
      localStorage.getItem("workspace-onboarded") !== "1"
    ) {
      checkedWelcome.current = true;
      setShowWelcome(true);
    }
    prevBookmarkCount.current = count;
  }, [data, dialog, options, page, showWelcome]);
  const dismissWelcome = () => {
    localStorage.setItem("workspace-onboarded", "1");
    setShowWelcome(false);
  };
  const startTour = () => {
    localStorage.setItem("workspace-onboarded", "1");
    setShowWelcome(false);
    if (page === "settings" || !find) go(HOME);
    setTourStep(0);
  };
  const openGuide = () => {
    setTourStep(null);
    setMenu("");
    setNavOpen(false);
    setShowWelcome(true);
  };
  const closeSearch = () => { setSearchOpen(false); setQuery(""); setFilter(false); };
  const toggleSearch = () => {
    if (searchOpen) { closeSearch(); return; }
    if (page === "settings") go(HOME);
    setSearchOpen(true);
    requestAnimationFrame(() => input.current?.focus());
  };
  const deleteSpaceBoards = targetSpace
    ? (data?.boards ?? []).filter(
        (b) => b.spaceId === targetSpace.id && !b.deletedAt,
      )
    : [];
  const deleteSpaceBoardIds = new Set(deleteSpaceBoards.map((b) => b.id));
  const deleteSpaceLinks = targetSpace
    ? (data?.bookmarks ?? []).filter(
        (r) => !r.deletedAt && deleteSpaceBoardIds.has(r.boardId),
      ).length
    : 0;
  const deleteBoardLinks = targetBoard
    ? (data?.bookmarks ?? []).filter(
        (r) => !r.deletedAt && r.boardId === targetBoard.id,
      ).length
    : 0;
  const activeSpaceBoards = useMemo(
    () =>
      find
        ? (data?.boards ?? []).filter(
            (b) => b.spaceId === find.id && !b.deletedAt,
          )
        : [],
    [find, data?.boards],
  );
  const activeGridCols = prefs.view === "list" ? 1 : maxCols;
  const boardWeights = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of data?.bookmarks ?? []) {
      if (!r.deletedAt) counts.set(r.boardId, (counts.get(r.boardId) ?? 0) + 1);
    }
    const w = new Map<string, number>();
    for (const b of activeSpaceBoards) {
      w.set(b.id, 2 + (b.collapsed ? 0 : Math.min(counts.get(b.id) ?? 0, 12)));
    }
    return w;
  }, [activeSpaceBoards, data?.bookmarks]);
  const resolvedBoardGrid = useMemo(
    () =>
      find && !q && !filter
        ? resolveBoardGrid(activeSpaceBoards, activeGridCols, boardWeights)
        : null,
    [find, q, filter, activeSpaceBoards, activeGridCols, boardWeights],
  );
  return (
    <div
      className={"workspace-shell" + (privateView ? " privacy-on" : "")}
      data-wallpaper={activeWallpaper}
      data-has-wallpaper-img={resolvedWallpaper.src ? "true" : undefined}
    >
      {resolvedWallpaper.src && (
        <img
          src={resolvedWallpaper.src}
          alt=""
          aria-hidden="true"
          className="workspace-wallpaper-img"
        />
      )}
      <WorkspaceBar spaces={data?.spaces ?? []} page={page} dark={dark}
        access={pricingEnabled ? (writable ? (label.startsWith("Trial") ? "Trial active" : "Subscription active") : "Account access") : "Pricing · Coming soon"}
        privateView={privateView} searchOpen={searchOpen}
        widgets={canvas && !q ? widgets : { pomodoro: false, notes: false, tasks: false }}
        timerRunning={pomodoro.state.running}
        timerText={formatClock(pomodoro.displayMs)}
        menuOpen={navOpen} onMenu={setNavOpen}
        go={go} addPage={() => open("space")} deletePage={(s) => s.id !== HOME && open("delete-space", [], INBOX, s)} addBoard={() => open("board")}
        addLink={() => open("edit", [], find ? data?.boards.find(b => b.spaceId === find.id && !b.deletedAt)?.id : INBOX)}
        onSearch={toggleSearch} onToggleWidget={toggleWidget} onTheme={() => switchMode(dark ? "light" : "dark")}
        onPrivacy={() => { localStorage.setItem("workspace-privacy", privateView ? "off" : "on"); setPrivateView(!privateView); }}
        onImport={() => open("import")} capture={() => open("capture")}
        onGuide={openGuide} onTour={startTour}/>
      <main
        className={
          "canvas-content" +
          (page === "settings"
            ? " settings-page"
            : find && prefs.view !== "list" && !q
              ? " space-view"
              : "")
        }
      >
        <h1 className={find && !q ? "sr-only" : "view-heading"}>{heading}</h1>
        <div>
          {!data ? (
            <div className="loading-status" role="status">
              <p>{msg || "Opening local workspace…"}</p>
              {msg && (
                <button
                  type="button"
                  onClick={() =>
                    void run(downloadRecovery, "Recovery file downloaded")
                  }
                >
                  Download recoverable records
                </button>
              )}
            </div>
          ) : page === "settings" ? (
            <Settings
              data={data}
              label={label}
              report={report}
              activeMode={activeMode}
              onGuide={openGuide}
              onTour={startTour}
              onThemeChoice={(t) => {
                const mode: WallpaperMode =
                  t === "system" ? (systemDark ? "dark" : "light") : t;
                switchMode(mode, false);
              }}
            />
          ) : (
            <>
              {!writable && (page === HOME || page === "inbox") && !q && (
                <Activation onError={report} />
              )}
              {searchOpen && <div className="toolbar search-panel" onKeyDown={e => { if(e.key === "Escape") {closeSearch(); document.querySelector<HTMLButtonElement>('[aria-label="Search workspace"]')?.focus();} }}>
                <label className="search">
                  <Search size={17} />
                  <input
                    ref={input}
                    aria-label="Search bookmarks"
                    placeholder="Search bookmarks, boards, or tags"
                    value={q}
                    onChange={(e) => {
                      performance.clearMarks("workspace-search-input");
                      performance.mark("workspace-search-input");
                      setQuery(e.target.value);
                    }}
                  />
                  <kbd>Ctrl K</kbd>
                </label>
                <button
                  className={filter ? "pressed" : ""}
                  onClick={() => setFilter(!filter)}
                >
                  <SlidersHorizontal size={16} />
                  Filters
                </button>
                <span className="divider" />
                <button
                  title="Grid view"
                  aria-label="Grid view"
                  className={prefs.view === "grid" ? "pressed" : ""}
                  onClick={() => void run(() => db.prefs({ view: "grid" }))}
                >
                  <Grid2X2 size={16} />
                </button>
                <button
                  title="List view"
                  aria-label="List view"
                  className={prefs.view === "list" ? "pressed" : ""}
                  onClick={() => void run(() => db.prefs({ view: "list" }))}
                >
                  <List size={18} />
                </button>
                <button title="Close search" aria-label="Close search" onClick={toggleSearch}><X size={16}/></button>
              </div>}
              {filter && (
                <div className="filters">
                  <label>
                    Source
                    <SelectMenu
                      ariaLabel="Filter by source"
                      value={source}
                      options={[
                        { value: "all", label: "All sources" },
                        { value: "Workspace", label: "Workspace" },
                        { value: "Chrome", label: "Chrome" },
                      ]}
                      onChange={setSourceFilter}
                    />
                  </label>
                  <label>
                    Space
                    <SelectMenu
                      ariaLabel="Filter by space"
                      value={spaceFilter}
                      options={[
                        { value: "", label: "All spaces" },
                        ...data.spaces.map((s) => ({
                          value: s.id,
                          label: s.name,
                        })),
                      ]}
                      onChange={(next) => {
                        setSpaceFilter(next);
                        setBoardFilter("");
                      }}
                    />
                  </label>
                  <label>
                    Board
                    <SelectMenu
                      ariaLabel="Filter by board"
                      value={boardFilter}
                      options={[
                        { value: "", label: "All boards" },
                        ...data.boards
                          .filter(
                            (b) => !spaceFilter || b.spaceId === spaceFilter,
                          )
                          .map((b) => ({
                            value: b.id,
                            label:
                              (data.spaces.find((s) => s.id === b.spaceId)
                                ?.name ?? "Workspace") +
                              " / " +
                              b.name,
                          })),
                      ]}
                      onChange={setBoardFilter}
                    />
                  </label>
                  <label>
                    Tag
                    <input value={tag} onChange={(e) => setTag(e.target.value)} />
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={starOnly}
                      onChange={(e) => setStarOnly(e.target.checked)}
                    />
                    Favorites
                  </label>
                </div>
              )}
              {(searchOpen || !find) && <div className="library-head">
                <h2>
                  {page === "trash"
                    ? "Deleted bookmarks"
                    : page === "native"
                      ? "Chrome folders"
                      : q
                        ? "Matches"
                        : "Bookmarks"}{" "}
                  <small>{filtered.length}</small>
                </h2>
                <div>
                  {page === "native" && native.granted && (
                    <button
                      type="button"
                      onClick={() =>
                        void chrome.tabs.create({ url: "chrome://bookmarks/" })
                      }
                    >
                      <ExternalLink size={15} />
                      Open Chrome bookmark manager
                    </button>
                  )}
                  {page === "trash" && filtered.length > 0 && (
                    <button
                      type="button"
                      className="danger"
                      onClick={() => open("purge", filtered)}
                    >
                      <Trash2 size={15} />
                      Empty Trash
                    </button>
                  )}
                  {page !== "trash" && (
                    <button
                      type="button"
                      title="Import bookmarks"
                      onClick={() => open("import")}
                    >
                      <ArrowDownToLine size={15} />
                      Import
                    </button>
                  )}
                  <button
                    type="button"
                    title="More tools"
                    aria-label="More tools"
                    aria-expanded={menu === "tools"}
                    onClick={() => setMenu(menu === "tools" ? "" : "tools")}
                  >
                    <MoreHorizontal size={17} />
                  </button>
                  {menu === "tools" && (
                    <div className="menu">
                      <button type="button" onClick={() => open("capture")}>
                        <FolderInput size={15} />
                        Save selected tabs
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedIds(
                            shown
                              .filter((r) => r.path === undefined)
                              .map((r) => r.id),
                          );
                          setMenu("");
                        }}
                      >
                        <CheckSquare size={15} />
                        Select visible workspace links
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void run(
                            () => exportFile("json"),
                            "Backup downloaded",
                          )
                        }
                      >
                        <Download size={15} />
                        Export workspace
                      </button>
                      {find && (
                        <button type="button" onClick={() => open("board")}>
                          <FolderPlus size={15} />
                          Add board
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void run(() =>
                            db.prefs({
                              density:
                                prefs.density === "compact"
                                  ? "comfortable"
                                  : "compact",
                            }),
                          )
                        }
                      >
                        <SlidersHorizontal size={15} />
                        Toggle density ({prefs.density === "compact" ? "Compact" : "Comfortable"})
                      </button>
                      {page === "trash" && filtered.length > 0 && (
                        <>
                          <hr />
                          <button
                            type="button"
                            className="menu-danger"
                            disabled={
                              !filtered.some(
                                (r) =>
                                  r.deletedAt &&
                                  r.deletedAt < Date.now() - 30 * 86400000,
                              )
                            }
                            onClick={() =>
                              open(
                                "purge",
                                filtered.filter(
                                  (r) =>
                                    r.deletedAt &&
                                    r.deletedAt < Date.now() - 30 * 86400000,
                                ),
                              )
                            }
                          >
                            <Trash2 size={15} />
                            Clean items older than 30 days
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
              }
              {selected.length > 0 && (
                <div className="bulk">
                  <b>{selected.length} selected</b>
                  <button onClick={() => actions(selected, "move")}>
                    Move
                  </button>
                  <button onClick={() => actions(selected, "tag")}>Tag</button>
                  <button
                    onClick={() =>
                      void run(() => exportFile("json", new Set(sel)))
                    }
                  >
                    Export
                  </button>
                  <button
                    onClick={() =>
                      void run(() =>
                        page === "trash"
                          ? db.change(selected, { deletedAt: null })
                          : trash(selected),
                      )
                    }
                  >
                    {page === "trash" ? "Restore" : "Trash"}
                  </button>
                  <button onClick={() => setSelectedIds([])}>Clear</button>
                </div>
              )}
              {page === "native" && !native.granted ? (
                <div className="empty">
                  <span className="empty-icon">
                    <Layers size={22} />
                  </span>
                  <h3>Connect Chrome bookmarks</h3>
                  <p>
                    Allow read-only access to see your existing folders here.
                  </p>
                  <button
                    type="button"
                    className="primary"
                    onClick={() => void run(native.request)}
                  >
                    Allow access
                  </button>
                </div>
              ) : (
                <div className={showFocusDock ? "workspace-split" : undefined}>
                  <div
                    className={
                      showFocusDock ? "workspace-board-area" : undefined
                    }
                  >
                    {groups.size === 0 && !(canvas && writable) ? (
                      <div className="empty">
                        <span className="empty-icon">
                          <Mark />
                        </span>
                        <h3>
                          {q || filter
                            ? "No matching bookmarks"
                            : page === "trash"
                              ? "Trash is empty"
                              : page === "favorites"
                                ? "No favorites yet"
                                : "No bookmarks yet"}
                        </h3>
                        <p>
                          {q || filter
                            ? "Try a different search or filter."
                            : page === "favorites"
                              ? "Favorite a saved link from its actions menu."
                              : page === "trash"
                                ? "Deleted workspace bookmarks appear here."
                                : "Save a link or import a bookmark collection to get started."}
                        </p>
                      </div>
                    ) : (
                      <DragSurface onMove={moveLink}>
                        {(() => {
                          const renderBoard = (
                            id: string,
                            rows: Row[],
                            colCount: number,
                            board?: Board,
                            prevEntry?: { board: Board; col: number; row: number },
                            destCell?: GridCell,
                          ) => {
                            const name =
                              board?.name ??
                              native.folders.find((f) => "native:" + f.id === id)
                                ?.path ??
                              (q ? "Matches" : heading);
                            const collapsed =
                              !q &&
                              (canvas && writable && board
                                ? board.collapsed
                                : closedFolders.includes(id));
                            const take = canvas
                              ? boardLimits[id] ?? 12
                              : rows.length;
                            return (
                              <BoardPanel
                                key={id}
                                id={id}
                                name={name}
                                count={rows.length}
                                collapsed={collapsed}
                                toggle={() =>
                                  canvas && writable && board
                                    ? void run(() => db.collapse(board))
                                    : setClosedFolders((ids) =>
                                        ids.includes(id)
                                          ? ids.filter((k) => k !== id)
                                          : [...ids, id],
                                      )
                                }
                                writableBoard={
                                  !!board && writable && page !== "trash"
                                }
                                menu={menu === "board:" + id}
                                toggleMenu={() =>
                                  setMenu(
                                    menu === "board:" + id ? "" : "board:" + id,
                                  )
                                }
                                add={
                                  board && (canvas || page === "inbox")
                                    ? () => open("edit", [], id)
                                    : undefined
                                }
                                launch={
                                  board && page !== "trash"
                                    ? () =>
                                        open(
                                          "launch",
                                          data.bookmarks.filter(
                                            (r) =>
                                              r.boardId === id &&
                                              !r.deletedAt &&
                                              launchURL(r.url),
                                          ),
                                        )
                                    : undefined
                                }
                                moveUp={
                                  canvas && writable && board && prevEntry
                                    ? () => {
                                        setMenu("");
                                        void run(
                                          () =>
                                            db.placeBoard(
                                              board,
                                              {
                                                col: prevEntry.col,
                                                swapBoardId: prevEntry.board.id,
                                              },
                                              colCount,
                                            ),
                                          "Board moved",
                                        );
                                      }
                                    : undefined
                                }
                                remove={
                                  board &&
                                  board.id !== INBOX &&
                                  writable &&
                                  page !== "trash"
                                    ? () =>
                                        open(
                                          "delete-board",
                                          [],
                                          board.id,
                                          undefined,
                                          board,
                                        )
                                    : undefined
                                }
                                dragBoard={
                                  canvas && writable && board
                                    ? (e) => {
                                        draggedBoard.current = board;
                                        e.dataTransfer.effectAllowed = "move";
                                        e.dataTransfer.setData(
                                          "text/plain",
                                          "workspace-board",
                                        );
                                        requestAnimationFrame(() => {
                                          if (
                                            draggedBoard.current?.id ===
                                            board.id
                                          ) {
                                            setDraggingBoardId(board.id);
                                          }
                                        });
                                      }
                                    : undefined
                                }
                                endDrag={() => {
                                  draggedBoard.current = undefined;
                                  setDraggingBoardId("");
                                  setDropCellKey("");
                                }}
                                drop={
                                  board && writable && page !== "trash"
                                    ? (e) => {
                                        e.preventDefault();
                                        setDropCellKey("");
                                        const from = draggedBoard.current;
                                        draggedBoard.current = undefined;
                                        setDraggingBoardId("");
                                        if (
                                          from &&
                                          from.id !== id &&
                                          from.spaceId === board.spaceId &&
                                          destCell
                                        ) {
                                          void run(
                                            () =>
                                              db.placeBoard(
                                                from,
                                                {
                                                  col: destCell.col,
                                                  swapBoardId: board.id,
                                                },
                                                colCount,
                                              ),
                                            "Board moved",
                                          );
                                        } else if (drag.current) {
                                          moveLink(
                                            drag.current.id,
                                            "board:" + id,
                                          );
                                        }
                                        drag.current = undefined;
                                      }
                                    : undefined
                                }
                              >
                                {canvas && id === INBOX && !rows.length && (
                                  <h3 className="new-inbox">
                                    No bookmarks yet
                                  </h3>
                                )}
                                <div
                                  className={
                                    "cards " + prefs.view + " " + prefs.density
                                  }
                                >
                                  {rows.slice(0, take).map(card)}
                                </div>
                                {canvas && rows.length > take && (
                                  <button
                                    className="show-links"
                                    onClick={() =>
                                      setBoardLimits((v) => ({
                                        ...v,
                                        [id]: take + 40,
                                      }))
                                    }
                                  >
                                    Show {Math.min(40, rows.length - take)} more
                                    links
                                  </button>
                                )}
                              </BoardPanel>
                            );
                          };

                          const single = prefs.view === "list" || !!q;
                          const colCount = single ? 1 : maxCols;
                          if (canvas && !single && resolvedBoardGrid) {
                            const grid = resolvedBoardGrid;
                            const flat = grid.columns.flat();
                            const indexByBoard = new Map(
                              flat.map((p, idx) => [p.board.id, idx]),
                            );
                            const handleColumnDrop = (col: number) => (
                              e: React.DragEvent<HTMLElement>,
                            ) => {
                              e.preventDefault();
                              setDropCellKey("");
                              const from = draggedBoard.current;
                              draggedBoard.current = undefined;
                              setDraggingBoardId("");
                              if (from && find && from.spaceId === find.id) {
                                void run(
                                  () => db.placeBoard(from, { col }, colCount),
                                  "Board moved",
                                );
                              }
                            };
                            const handleColumnDrag = (key: string) => ({
                              onDragEnter: (e: React.DragEvent<HTMLElement>) => {
                                if (!draggedBoard.current) return;
                                e.preventDefault();
                                setDropCellKey(key);
                              },
                              onDragOver: (e: React.DragEvent<HTMLElement>) => {
                                if (!draggedBoard.current) return;
                                e.preventDefault();
                                if (e.dataTransfer)
                                  e.dataTransfer.dropEffect = "move";
                                if (dropCellKey !== key) setDropCellKey(key);
                              },
                              onDragLeave: (e: React.DragEvent<HTMLElement>) => {
                                if (
                                  !e.currentTarget.contains(
                                    e.relatedTarget as Node,
                                  )
                                ) {
                                  setDropCellKey((cur) =>
                                    cur === key ? "" : cur,
                                  );
                                }
                              },
                            });
                            return (
                              <div
                                className={
                                  "board-canvas board-cols " +
                                  (colCount === 1
                                    ? "single-column"
                                    : "cols-" + colCount) +
                                  (draggingBoardId ? " is-grid-dragging" : "")
                                }
                              >
                                {grid.columns.map((colEntries, c) => {
                                  const colDropKey = `col:${c}`;
                                  const isAddCol = writable && c === grid.addCol;
                                  const addKey = `add:${c}`;
                                  const isHoveredCol =
                                    dropCellKey === colDropKey;
                                  const isHoveredAdd = dropCellKey === addKey;
                                  return (
                                    <div
                                      key={c}
                                      data-grid-col={c}
                                      className="board-col"
                                    >
                                      {colEntries.map((entry) => {
                                        const idx =
                                          indexByBoard.get(entry.board.id) ?? 0;
                                        const prevEntry =
                                          idx > 0 ? flat[idx - 1] : undefined;
                                        return renderBoard(
                                          entry.board.id,
                                          groups.get(entry.board.id) ?? [],
                                          colCount,
                                          entry.board,
                                          prevEntry,
                                          { col: entry.col, row: entry.row },
                                        );
                                      })}
                                      {isAddCol && (
                                        <div
                                          className={
                                            "grid-slot is-add-slot" +
                                            (draggingBoardId
                                              ? " is-drop-ready"
                                              : "") +
                                            (isHoveredAdd
                                              ? " is-drop-target"
                                              : "")
                                          }
                                          {...handleColumnDrag(addKey)}
                                          onDrop={handleColumnDrop(c)}
                                        >
                                          <button
                                            type="button"
                                            className="add-board-slot"
                                            data-tour="add-board"
                                            aria-label="Create new board"
                                            onClick={() =>
                                              open(
                                                "board",
                                                [],
                                                INBOX,
                                                undefined,
                                                undefined,
                                                {
                                                  col: c,
                                                  row: colEntries.length,
                                                },
                                              )
                                            }
                                          >
                                            <Plus size={17} />
                                            <span>
                                              {isHoveredAdd
                                                ? "Drop board here"
                                                : "Add board"}
                                            </span>
                                          </button>
                                        </div>
                                      )}
                                      {writable && (
                                        <div
                                          data-col-drop={c}
                                          aria-label={
                                            draggingBoardId
                                              ? `Move board to column ${c + 1}`
                                              : undefined
                                          }
                                          className={
                                            "grid-slot col-drop-zone" +
                                            (draggingBoardId
                                              ? " is-drop-ready"
                                              : "") +
                                            (isHoveredCol
                                              ? " is-drop-target"
                                              : "")
                                          }
                                          {...handleColumnDrag(colDropKey)}
                                          onDrop={handleColumnDrop(c)}
                                        >
                                          {draggingBoardId && (
                                            <span className="grid-slot-hint">
                                              {isHoveredCol
                                                ? "Drop board here"
                                                : "Move here"}
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          }

                          const cols = Array.from(
                            { length: colCount },
                            () =>
                              [] as { id: string; rows: Row[]; index: number }[],
                          );
                          orderedGroups.forEach(([id, rows], index) => {
                            cols[index % colCount].push({ id, rows, index });
                          });
                          return (
                            <div
                              className={
                                "board-canvas " +
                                (single ? "single-column" : "cols-" + colCount)
                              }
                            >
                              {cols.map((col, colIndex) => (
                                <div key={colIndex} className="board-col">
                                  {col.map(({ id, rows }) =>
                                    renderBoard(
                                      id,
                                      rows,
                                      colCount,
                                      data.boards.find(
                                        (b) => b.id === id && !b.deletedAt,
                                      ),
                                    ),
                                  )}
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                      </DragSurface>
                    )}
                  </div>
                  {showFocusDock && (
                    <FocusDock
                      pomodoro={pomodoro}
                      widgets={widgets}
                      onCloseWidget={closeWidget}
                      onNotify={setMessage}
                    />
                  )}
                </div>
              )}
              {((!canvas && filtered.length > limit) ||
                (page === "inbox" && filtered.length > 0)) && (
                <div className="subpage-actions">
                  {!canvas && filtered.length > limit && (
                    <button type="button" onClick={() => setLimit(limit + 80)}>
                      Show more bookmarks
                    </button>
                  )}
                  {page === "inbox" && filtered.length > 0 && (
                    <button
                      type="button"
                      className="primary"
                      onClick={() =>
                        open(
                          "launch",
                          filtered.filter((r) => launchURL(r.url)),
                        )
                      }
                    >
                      <ExternalLink size={15} />
                      Preview and open Inbox
                    </button>
                  )}
                </div>
              )}
              {data.bookmarks.length >= 100 && prefs.reminder && (
                <div className="notice">
                  Keep a copy outside this profile.{" "}
                  <button onClick={() => void run(() => exportFile("json"))}>
                    Download backup
                  </button>{" "}
                  <button
                    onClick={() =>
                      void run(() => db.prefs({ reminder: false }))
                    }
                  >
                    Dismiss
                  </button>
                </div>
              )}
              {!canvas && <footer className="workspace-foot">
                <LockKeyhole size={13} />
                Your bookmarks stay on this browser.
                <a href={portal("/support")} target="_blank" rel="noreferrer">
                  Workspace help <ArrowUpRight size={13} />
                </a>
              </footer>}
            </>
          )}
        </div>
      </main>
      {page !== "settings" && (
        <StylePicker
          mode={activeMode}
          wallpaper={activeWallpaper}
          savedWallpapers={savedWallpapers}
          onModeChange={switchMode}
          onWallpaperChange={(id) => selectWallpaper(id, activeMode)}
          onSavedChange={(list, selectedId) => {
            setSavedWallpapers(list);
            if (selectedId) {
              selectWallpaper(selectedId, activeMode);
              setMessage("Wallpaper uploaded");
            }
          }}
          onRemoveSaved={(id) => void handleRemoveSaved(id)}
          onOpenGallery={() => setGalleryOpen(true)}
          onError={report}
        />
      )}
      {galleryOpen && (
        <MoreWallpapersModal
          activeId={activeWallpaper}
          savedWallpapers={savedWallpapers}
          onSelect={handleGallerySelect}
          onClose={() => setGalleryOpen(false)}
        />
      )}
      {showWelcome && data && (
        <OnboardingModal
          onClose={dismissWelcome}
          onStartTour={startTour}
          onImport={() => {
            dismissWelcome();
            open("import");
          }}
        />
      )}
      {tourStep !== null && (
        <GuidedTour
          step={tourStep}
          onStep={setTourStep}
          onClose={() => setTourStep(null)}
        />
      )}
      {(msg || native.error) && (
        <div className="toast" role="status">
          <span>{msg || native.error}</span>
          {undo.length > 0 && (
            <button
              onClick={() =>
                void run(async () => {
                  await db.change(undo, { deletedAt: null });
                  setUndoRows([]);
                }, "Restored")
              }
            >
              Undo
            </button>
          )}
          <button aria-label="Dismiss message" onClick={() => setMessage("")}>
            <X size={15} />
          </button>
        </div>
      )}
      {dialog && data && (
        <Modal
          title={
            {
              edit: edit ? "Edit bookmark" : "Add bookmark",
              space: "New page",
              board: "New board",
              "delete-space": "Delete page",
              "delete-board": "Delete board",
              import: "Import bookmarks",
              capture: "Save selected tabs",
              move: "Move bookmarks",
              tag: "Tag bookmarks",
              launch: "Open board links",
              purge: "Permanently delete bookmarks",
            }[dialog]
          }
          close={() => {
            if (!busy) close();
          }}
        >
          {dialog === "edit" ? (
            <Editor
              data={data}
              initial={edit ?? blankFields()}
              edit={edit}
              defaultBoard={group}
              done={() => {
                close();
                setMessage("Bookmark saved on this browser");
              }}
            />
          ) : dialog === "import" ? (
            <Transfer
              data={data}
              native={native.rows}
              folders={native.folders}
              request={native.request}
              done={(s) => {
                close();
                setMessage(s);
              }}
            />
          ) : dialog === "capture" ? (
            <TabCapture
              data={data}
              done={(s) => {
                close();
                setMessage(s);
              }}
            />
          ) : (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                void submit(
                  async () => {
                    if (dialog === "space" || dialog === "board") {
                      const id = await db.createGroup(
                        name,
                        dialog === "board" ? (find?.id ?? HOME) : undefined,
                        dialog === "board"
                          ? (targetCell ?? resolvedBoardGrid?.addCell)
                          : undefined,
                      );
                      if (dialog === "space") go(id);
                      else if (!find || q || filter) go(find?.id ?? HOME);
                    } else if (dialog === "move")
                      await db.change(editRows.current, { boardId: group });
                    else if (dialog === "tag")
                      await db.change(
                        editRows.current,
                        {},
                        name
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      );
                    else if (dialog === "purge")
                      await db.purge(editRows.current);
                    else if (dialog === "delete-space") {
                      if (!targetSpace) return;
                      await db.deleteSpace(targetSpace.id);
                      if (page === targetSpace.id) go(HOME);
                      if (spaceFilter === targetSpace.id) {
                        setSpaceFilter("");
                        setBoardFilter("");
                      }
                    } else if (dialog === "delete-board") {
                      if (!targetBoard) return;
                      await db.deleteBoard(targetBoard.id);
                      if (boardFilter === targetBoard.id) setBoardFilter("");
                    } else if (dialog === "launch") {
                      await requireAccess();
                      for (const r of chosen) {
                        const url = launchURL(r.url);
                        if (url)
                          await chrome.tabs.create({ url, active: false });
                      }
                      void milestone("project_launched").catch(() => {});
                    }
                  },
                  dialog === "launch"
                    ? "Board opened"
                    : dialog === "delete-space"
                      ? "Page deleted"
                      : dialog === "delete-board"
                        ? "Board deleted"
                        : "Change saved",
                );
              }}
            >
              {(dialog === "space" ||
                dialog === "board" ||
                dialog === "tag") && (
                <label>
                  {dialog === "tag" ? "Tags, separated by commas" : "Name"}
                  <input
                    required
                    value={name}
                    maxLength={500}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
              )}
              {dialog === "move" && (
                <BoardPicker {...data} value={group} onChange={setBoardId} />
              )}
              {dialog === "launch" && (
                <>
                  <p>Open {chosen.length} links in new tabs?</p>
                  <ul>
                    {chosen.slice(0, 15).map((r) => (
                      <li key={r.id}>{r.title}</li>
                    ))}
                  </ul>
                  {chosen.length > 10 && (
                    <label className="check">
                      <input type="checkbox" required />I confirm opening{" "}
                      {chosen.length} tabs.
                    </label>
                  )}
                </>
              )}
              {dialog === "purge" && (
                <p>
                  Permanently delete {chosen.length} items? A recovery snapshot
                  will be saved before removal.
                </p>
              )}
              {dialog === "delete-space" && targetSpace && (
                <p>
                  Delete page &ldquo;{targetSpace.name}&rdquo;? This removes{" "}
                  {deleteSpaceBoards.length}{" "}
                  {deleteSpaceBoards.length === 1 ? "board" : "boards"} and moves{" "}
                  {deleteSpaceLinks}{" "}
                  {deleteSpaceLinks === 1 ? "bookmark" : "bookmarks"} to Trash. A
                  recovery snapshot will be saved before removal.
                </p>
              )}
              {dialog === "delete-board" && targetBoard && (
                <p>
                  Delete board &ldquo;{targetBoard.name}&rdquo;? This moves{" "}
                  {deleteBoardLinks}{" "}
                  {deleteBoardLinks === 1 ? "bookmark" : "bookmarks"} to Trash. A
                  recovery snapshot will be saved before removal.
                </p>
              )}
              {error && <p role="alert">{error}</p>}
              {dialog === "purge" ||
              dialog === "delete-space" ||
              dialog === "delete-board" ? (
                <div className="actions">
                  <button type="button" onClick={close} disabled={busy}>
                    Cancel
                  </button>
                  <button className="danger" disabled={busy}>
                    {dialog === "delete-space"
                      ? "Delete page"
                      : dialog === "delete-board"
                        ? "Delete board"
                        : "Delete permanently"}
                  </button>
                </div>
              ) : (
                <button className="primary" disabled={busy}>
                  {dialog === "launch"
                    ? "Open " + chosen.length + " tabs"
                    : "Save"}
                </button>
              )}
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}
