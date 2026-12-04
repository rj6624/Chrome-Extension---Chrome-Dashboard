import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  BookmarkPlus,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  Clock3,
  Compass,
  Eye,
  EyeOff,
  FilePlus2,
  FolderInput,
  FolderPlus,
  HelpCircle,
  Inbox,
  Layers,
  LayoutGrid,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Star,
  StickyNote,
  Sun,
  Timer,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { HOME, type Space } from "@workspace/domain";
import { order } from "./db";
import type { FocusWidgetId, FocusWidgetsState } from "./FocusDock";
import { Logo } from "./ui";

type Props = {
  spaces: Space[];
  page: string;
  access: string;
  privateView: boolean;
  dark: boolean;
  searchOpen: boolean;
  widgets: FocusWidgetsState;
  timerRunning: boolean;
  timerText: string;
  menuOpen: boolean;
  onMenu: (open: boolean) => void;
  go: (id: string) => void;
  addPage: () => void;
  deletePage: (space: Space) => void;
  addBoard: () => void;
  addLink: () => void;
  onSearch: () => void;
  onToggleWidget: (id: FocusWidgetId) => void;
  onPrivacy: () => void;
  onTheme: () => void;
  onImport: () => void;
  capture: () => void;
  onGuide: () => void;
  onTour: () => void;
};
export function Tool({
  name,
  icon: Icon,
  onClick,
  pressed,
  tour,
}: {
  name: string;
  icon: LucideIcon;
  onClick: () => void;
  pressed?: boolean;
  tour?: string;
}) {
  return (
    <button
      type="button"
      className="tool"
      data-tour={tour}
      aria-label={name}
      title={name}
      aria-pressed={pressed}
      onClick={onClick}
    >
      <Icon size={16} strokeWidth={1.85} />
    </button>
  );
}
export function WorkspaceBar(p: Props) {
  const menu = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const tabsRef = useRef<HTMLElement>(null);
  const suppressClick = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [scrollState, setScrollState] = useState({
    overflow: false,
    left: false,
    right: false,
  });
  const customSpaces = p.spaces
    .filter((s) => s.id !== HOME && !s.deletedAt)
    .sort(order);
  const activePage = customSpaces.find((s) => s.id === p.page);
  const syncScrollState = useCallback(() => {
    const el = tabsRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const overflow = maxScroll > 2;
    const left = overflow && el.scrollLeft > 2;
    const right = overflow && el.scrollLeft < maxScroll - 2;
    setScrollState((prev) =>
      prev.overflow === overflow && prev.left === left && prev.right === right
        ? prev
        : { overflow, left, right },
    );
  }, []);
  useEffect(() => {
    const el = tabsRef.current;
    if (!el) return;
    syncScrollState();
    const raf = requestAnimationFrame(syncScrollState);
    const onScroll = () => syncScrollState();
    const onWheel = (e: WheelEvent) => {
      const current = tabsRef.current;
      if (!current || current.scrollWidth <= current.clientWidth + 2) return;
      if (e.ctrlKey) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!delta) return;
      e.preventDefault();
      current.scrollLeft += delta;
      syncScrollState();
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", syncScrollState);
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(syncScrollState)
        : null;
    ro?.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", syncScrollState);
      ro?.disconnect();
    };
  }, [customSpaces.length, syncScrollState]);
  useEffect(() => {
    const el = tabsRef.current;
    if (!el) return;
    const current = el.querySelector<HTMLElement>('[aria-current="page"]');
    const target = current?.closest<HTMLElement>(".page-tab-item") ?? current;
    target?.scrollIntoView?.({
      behavior: "smooth",
      block: "nearest",
      inline: "nearest",
    });
    const t = setTimeout(syncScrollState, 220);
    return () => clearTimeout(t);
  }, [p.page, customSpaces.length, syncScrollState]);
  const scrollTabsBy = (direction: -1 | 1) => {
    const el = tabsRef.current;
    if (!el) return;
    const step = Math.max(160, Math.floor(el.clientWidth * 0.7)) * direction;
    if (typeof el.scrollBy === "function") {
      el.scrollBy({ left: step, behavior: "smooth" });
    } else {
      el.scrollLeft += step;
    }
    syncScrollState();
    setTimeout(syncScrollState, 240);
  };
  const onTabsPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    const el = tabsRef.current;
    if (!el || e.button !== 0 || e.pointerType === "touch") return;
    if (el.scrollWidth <= el.clientWidth + 2) return;
    const startX = e.clientX;
    const startScroll = el.scrollLeft;
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (!moved && Math.abs(dx) <= 5) return;
      if (!moved) {
        moved = true;
        suppressClick.current = true;
        setDragging(true);
      }
      el.scrollLeft = startScroll - dx;
      syncScrollState();
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", cleanup);
      window.removeEventListener("pointercancel", cleanup);
      setDragging(false);
      if (moved) {
        requestAnimationFrame(() => {
          suppressClick.current = false;
        });
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", cleanup);
    window.addEventListener("pointercancel", cleanup);
  };
  useEffect(() => {
    if (!p.menuOpen) return;
    const dismiss = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) p.onMenu(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        p.onMenu(false);
        toggle.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [p.menuOpen, p.onMenu]);
  const views = [
    ["inbox", "Inbox", Inbox],
    ["favorites", "Favorites", Star],
    ["recent", "Recent", Clock3],
    ["native", "Chrome bookmarks", Layers],
    ["trash", "Trash", Trash2],
  ] as const;
  return (
    <header className="workspace-bar">
      <button
        type="button"
        className="wordmark"
        onClick={() => p.go(HOME)}
        title="Bookmark Workspace home"
        aria-label="Bookmark Workspace home"
      >
        {p.page !== HOME && (
          <ChevronLeft size={16} className="bar-chevron" aria-hidden="true" />
        )}
        <Logo />
      </button>
      <span className="bar-divider" aria-hidden="true" />
      <div className="page-tabs-shell">
        {scrollState.overflow && (
          <button
            type="button"
            className="page-scroll-btn"
            title="Scroll pages left"
            aria-label="Scroll pages left"
            disabled={!scrollState.left}
            onClick={() => scrollTabsBy(-1)}
          >
            <ChevronLeft size={15} />
          </button>
        )}
        <nav
          ref={tabsRef}
          className={
            "page-tabs" +
            (scrollState.overflow ? " has-overflow" : "") +
            (scrollState.left ? " has-left-fade" : "") +
            (scrollState.right ? " has-right-fade" : "") +
            (dragging ? " is-dragging" : "")
          }
          aria-label="Pages"
          onPointerDown={onTabsPointerDown}
          onClickCapture={(e) => {
            if (!suppressClick.current) return;
            suppressClick.current = false;
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <button
            type="button"
            className="page-tab"
            aria-current={p.page === HOME ? "page" : undefined}
            onClick={() => p.go(HOME)}
          >
            Main
          </button>
          {customSpaces.map((s) => {
            const active = p.page === s.id;
            return (
              <div
                key={s.id}
                className={"page-tab-item" + (active ? " is-active" : "")}
              >
                <button
                  type="button"
                  className="page-tab"
                  title={s.name}
                  aria-current={active ? "page" : undefined}
                  onClick={() => p.go(s.id)}
                >
                  <span className="page-tab-label">{s.name}</span>
                </button>
                <button
                  type="button"
                  className="page-tab-delete"
                  title={"Delete " + s.name + " page"}
                  aria-label={"Delete " + s.name + " page"}
                  onClick={() => p.deletePage(s)}
                >
                  <X size={12} strokeWidth={2.2} />
                </button>
              </div>
            );
          })}
        </nav>
        {scrollState.overflow && (
          <button
            type="button"
            className="page-scroll-btn"
            title="Scroll pages right"
            aria-label="Scroll pages right"
            disabled={!scrollState.right}
            onClick={() => scrollTabsBy(1)}
          >
            <ChevronRight size={15} />
          </button>
        )}
        <button
          type="button"
          className="add-page"
          title="Add page"
          aria-label="Add page"
          onClick={p.addPage}
        >
          <Plus size={15} />
        </button>
      </div>
      <div className="bar-tools">
        <div className="tool-group">
          <button
            type="button"
            className="tool search-trigger"
            data-tour="search"
            aria-label="Search workspace"
            title="Search workspace (Ctrl+K)"
            aria-pressed={p.searchOpen}
            onClick={p.onSearch}
          >
            <Search size={15} strokeWidth={1.9} />
            <span className="search-trigger-label">Search</span>
            <kbd className="search-trigger-kbd">Ctrl K</kbd>
          </button>
          <Tool
            name="Add board"
            icon={FolderPlus}
            tour="add-board-bar"
            onClick={p.addBoard}
          />
          <Tool
            name="Add bookmark"
            icon={BookmarkPlus}
            tour="add-bookmark"
            onClick={p.addLink}
          />
          <button
            type="button"
            className={"tool focus-trigger" + (p.timerRunning ? " is-running" : "")}
            aria-label="Toggle Pomodoro timer"
            title="Pomodoro timer"
            aria-pressed={p.widgets.pomodoro}
            onClick={() => p.onToggleWidget("pomodoro")}
          >
            <Timer size={16} strokeWidth={1.85} />
            {p.timerRunning && (
              <span className="focus-trigger-time">{p.timerText}</span>
            )}
          </button>
          <Tool
            name="Toggle Notes"
            icon={StickyNote}
            pressed={p.widgets.notes}
            onClick={() => p.onToggleWidget("notes")}
          />
          <Tool
            name="Toggle Tasks"
            icon={CheckSquare}
            pressed={p.widgets.tasks}
            onClick={() => p.onToggleWidget("tasks")}
          />
        </div>
        <span className="bar-divider" aria-hidden="true" />
        <div className="tool-group">
          <Tool
            name="Privacy mode"
            icon={p.privateView ? EyeOff : Eye}
            pressed={p.privateView}
            onClick={p.onPrivacy}
          />
          <Tool
            name="Dark mode"
            icon={p.dark ? Sun : Moon}
            onClick={p.onTheme}
          />
          <Tool
            name="Settings"
            icon={Settings}
            pressed={p.page === "settings"}
            onClick={() => p.go("settings")}
          />
          <Tool
            name={p.access}
            icon={CircleUserRound}
            onClick={() => p.go("settings")}
          />
          <div ref={menu} className="menu-anchor">
            <button
              type="button"
              className="tool"
              ref={toggle}
              aria-expanded={p.menuOpen}
              aria-label="Workspace menu"
              title="Workspace menu"
              onClick={() => p.onMenu(!p.menuOpen)}
            >
              <Menu size={17} />
            </button>
            {p.menuOpen && (
              <nav className="menu nav-menu" aria-label="Workspace navigation">
                {views.map(([id, label, Icon]) => (
                  <button
                    type="button"
                    key={id}
                    aria-current={p.page === id ? "page" : undefined}
                    onClick={() => p.go(id)}
                  >
                    <Icon size={15} />
                    {label}
                  </button>
                ))}
                <hr />
                <button
                  type="button"
                  aria-label="Import bookmarks from file or Chrome"
                  onClick={p.onImport}
                >
                  <Upload size={15} />
                  Import
                </button>
                <button type="button" onClick={p.capture}>
                  <FolderInput size={15} />
                  Save selected tabs
                </button>
                <button type="button" onClick={p.addPage}>
                  <FilePlus2 size={15} />
                  Add page
                </button>
                <button type="button" onClick={p.addBoard}>
                  <LayoutGrid size={15} />
                  Add board
                </button>
                {activePage && (
                  <button
                    type="button"
                    className="menu-danger"
                    onClick={() => p.deletePage(activePage)}
                  >
                    <Trash2 size={15} />
                    Delete current page
                  </button>
                )}
                <hr />
                <button
                  type="button"
                  aria-pressed={p.widgets.pomodoro}
                  onClick={() => p.onToggleWidget("pomodoro")}
                >
                  <Timer size={15} />
                  Pomodoro timer
                  {p.widgets.pomodoro && (
                    <Check size={14} className="menu-check" />
                  )}
                </button>
                <button
                  type="button"
                  aria-pressed={p.widgets.notes}
                  onClick={() => p.onToggleWidget("notes")}
                >
                  <StickyNote size={15} />
                  Quick Notes
                  {p.widgets.notes && <Check size={14} className="menu-check" />}
                </button>
                <button
                  type="button"
                  aria-pressed={p.widgets.tasks}
                  onClick={() => p.onToggleWidget("tasks")}
                >
                  <CheckSquare size={15} />
                  Tasks
                  {p.widgets.tasks && <Check size={14} className="menu-check" />}
                </button>
                <hr />
                <button type="button" onClick={p.onGuide}>
                  <HelpCircle size={15} />
                  Welcome &amp; quick tips
                </button>
                <button type="button" onClick={p.onTour}>
                  <Compass size={15} />
                  Take quick tour
                </button>
              </nav>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
