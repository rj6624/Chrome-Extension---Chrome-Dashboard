import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Maximize2, Minimize2, Search, X } from "lucide-react";
import { SelectMenu } from "./SelectMenu";
import {
  GALLERY_CATEGORIES,
  GALLERY_WALLPAPERS,
  saveGalleryWallpaper,
  type SavedWallpaper,
  type WallpaperCategory,
  type WallpaperMode,
  type WallpaperPreset,
} from "./wallpapers";

type ModeFilter = "both" | WallpaperMode;
type SortBy = "recent" | "name" | "category";

export function MoreWallpapersModal({
  activeId,
  savedWallpapers,
  onSelect,
  onClose,
}: {
  activeId: string;
  savedWallpapers: SavedWallpaper[];
  onSelect: (list: SavedWallpaper[], preset: WallpaperPreset) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"All" | WallpaperCategory>("All");
  const [modeFilter, setModeFilter] = useState<ModeFilter>("both");
  const [sortBy, setSortBy] = useState<SortBy>("recent");
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);

  const savedSet = useMemo(
    () => new Set(savedWallpapers.map((w) => w.id)),
    [savedWallpapers],
  );

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GALLERY_WALLPAPERS.filter((w) => {
      if (category !== "All" && w.category !== category) return false;
      if (modeFilter !== "both" && w.mode !== modeFilter) return false;
      if (q) {
        const hay = [w.label, w.category ?? "", ...(w.tags ?? [])]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      if (sortBy === "name") return a.label.localeCompare(b.label);
      if (sortBy === "category")
        return (
          (a.category ?? "").localeCompare(b.category ?? "") ||
          a.label.localeCompare(b.label)
        );
      return (b.order ?? 0) - (a.order ?? 0);
    });
  }, [query, category, modeFilter, sortBy]);

  async function pick(preset: WallpaperPreset) {
    const { list } = await saveGalleryWallpaper(preset);
    onSelect(list, preset);
  }

  return (
    <dialog
      ref={ref}
      className={"gallery-dialog" + (expanded ? " is-fullscreen" : "")}
      aria-label="More Wallpapers"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="gallery-head">
        <h2>More Wallpapers</h2>
        <label className="gallery-search">
          <Search size={15} />
          <input
            aria-label="Search wallpapers"
            placeholder="Search here"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              className="gallery-clear"
              aria-label="Clear wallpaper search"
              onClick={() => setQuery("")}
            >
              <X size={13} />
            </button>
          )}
        </label>
        <div className="gallery-head-actions">
          <button
            type="button"
            className="gallery-icon-btn"
            aria-label={
              expanded ? "Exit expanded gallery" : "Expand gallery"
            }
            title={expanded ? "Restore size" : "Expand"}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
          <button
            type="button"
            className="gallery-icon-btn"
            aria-label="Close"
            title="Close"
            onClick={onClose}
          >
            <X size={17} />
          </button>
        </div>
      </div>

      <div className="gallery-filters">
        <div
          className="gallery-categories"
          role="group"
          aria-label="Wallpaper categories"
        >
          {GALLERY_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              className="gallery-cat-pill"
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="gallery-right-filters">
          <div
            className="gallery-mode-group"
            role="group"
            aria-label="Wallpaper color filter"
          >
            {(
              [
                ["both", "Both"],
                ["dark", "Dark"],
                ["light", "Light"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className="gallery-mode-pill"
                aria-pressed={modeFilter === val}
                onClick={() => setModeFilter(val)}
              >
                {label}
              </button>
            ))}
          </div>
          <SelectMenu
            className="gallery-sort-select"
            ariaLabel="Sort wallpapers"
            value={sortBy}
            options={[
              { value: "recent", label: "Recent" },
              { value: "name", label: "Name" },
              { value: "category", label: "Category" },
            ]}
            onChange={(next) => setSortBy(next as SortBy)}
          />
        </div>
      </div>

      <div className="gallery-scroll">
        {items.length === 0 ? (
          <div className="gallery-empty">
            <p>No wallpapers match your current search or filter.</p>
          </div>
        ) : (
          <div className="gallery-grid" role="listbox" aria-label="Wallpaper gallery">
            {items.map((w) => {
              const active = activeId === w.id;
              const saved = savedSet.has(w.id);
              return (
                <button
                  key={w.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  aria-label={w.label}
                  className={"gallery-item" + (active ? " is-active" : "")}
                  onClick={() => void pick(w)}
                >
                  <img
                    src={w.src}
                    alt={w.label}
                    className="gallery-item-img"
                    loading="lazy"
                  />
                  <span className="gallery-item-overlay">
                    <span className="gallery-item-title">{w.label}</span>
                    <span className="gallery-item-meta">
                      {w.category} · {w.mode === "dark" ? "Dark" : "Light"}
                    </span>
                  </span>
                  {(active || saved) && (
                    <span className="gallery-item-badge">
                      <Check size={11} />
                      {active ? "Active" : "Saved"}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </dialog>
  );
}
