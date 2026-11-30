import { useEffect, useRef, useState } from "react";
import { ChevronUp, Image as ImageIcon, Trash2, Upload, Sparkles } from "lucide-react";
import {
  DARK_WALLPAPERS,
  LIGHT_WALLPAPERS,
  uploadWallpaperFile,
  type SavedWallpaper,
  type WallpaperMode,
} from "./wallpapers";

type Props = {
  mode: WallpaperMode;
  wallpaper: string;
  savedWallpapers: SavedWallpaper[];
  onModeChange: (mode: WallpaperMode) => void;
  onWallpaperChange: (id: string) => void;
  onSavedChange: (list: SavedWallpaper[], selectedId?: string) => void;
  onRemoveSaved: (id: string) => void;
  onOpenGallery: () => void;
  onError: (msg: string) => void;
};

export function StylePicker({
  mode,
  wallpaper,
  savedWallpapers,
  onModeChange,
  onWallpaperChange,
  onSavedChange,
  onRemoveSaved,
  onOpenGallery,
  onError,
}: Props) {
  const [open, setOpen] = useState(false);
  const [downloadedOpen, setDownloadedOpen] = useState(true);
  const [starterOpen, setStarterOpen] = useState(true);
  const [uploading, setUploading] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const starterList = mode === "dark" ? DARK_WALLPAPERS : LIGHT_WALLPAPERS;
  const downloadedList = savedWallpapers.filter((w) => w.mode === mode);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const { entry, list } = await uploadWallpaperFile(file, mode);
      onSavedChange(list, entry.id);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div ref={wrap} className="style-picker-anchor">
      {open && (
        <section
          className="style-popover"
          aria-label="Style and wallpaper selection"
        >
          <header className="style-popover-head">
            <h2>Style</h2>
          </header>
          <div className="style-mode-toggle" role="group" aria-label="Color mode">
            <button
              type="button"
              className="style-mode-btn"
              aria-pressed={mode === "dark"}
              onClick={() => onModeChange("dark")}
            >
              Dark
            </button>
            <button
              type="button"
              className="style-mode-btn"
              aria-pressed={mode === "light"}
              onClick={() => onModeChange("light")}
            >
              Light
            </button>
          </div>

          <div className="style-scroll-body">
            <div className="style-section">
              <button
                type="button"
                className="style-section-toggle"
                aria-expanded={downloadedOpen}
                onClick={() => setDownloadedOpen((v) => !v)}
              >
                <span className="style-section-left">
                  <span>DOWNLOADED WALLPAPERS</span>
                  <span className="style-count-pill">{downloadedList.length}</span>
                </span>
                <ChevronUp
                  size={15}
                  className={
                    "style-chevron" + (!downloadedOpen ? " is-collapsed" : "")
                  }
                />
              </button>
              {downloadedOpen && (
                downloadedList.length === 0 ? (
                  <p className="style-empty-note">
                    Upload your own image or pick from More Wallpapers below.
                  </p>
                ) : (
                  <div
                    className="wallpaper-grid"
                    role="listbox"
                    aria-label="Downloaded wallpapers"
                  >
                    {downloadedList.map((w) => {
                      const selected = wallpaper === w.id;
                      return (
                        <div
                          key={w.id}
                          className={
                            "wallpaper-card" + (selected ? " is-selected" : "")
                          }
                        >
                          <button
                            type="button"
                            role="option"
                            aria-selected={selected}
                            aria-label={w.label}
                            title={w.label}
                            className="wallpaper-card-btn"
                            onClick={() => onWallpaperChange(w.id)}
                          >
                            <span className="wallpaper-thumb-frame">
                              <img
                                src={w.src}
                                alt=""
                                className="wallpaper-thumb-img"
                              />
                            </span>
                            <span className="wallpaper-card-label">
                              {w.label}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="wallpaper-delete-btn"
                            aria-label={"Remove " + w.label}
                            title={"Remove " + w.label}
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveSaved(w.id);
                            }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )
              )}
            </div>

            <div className="style-section">
              <button
                type="button"
                className="style-section-toggle"
                aria-expanded={starterOpen}
                onClick={() => setStarterOpen((v) => !v)}
              >
                <span className="style-section-left">
                  <span>STARTER WALLPAPERS</span>
                  <span className="style-count-pill">{starterList.length}</span>
                </span>
                <ChevronUp
                  size={15}
                  className={
                    "style-chevron" + (!starterOpen ? " is-collapsed" : "")
                  }
                />
              </button>
              {starterOpen && (
                <div
                  className="wallpaper-grid"
                  role="listbox"
                  aria-label="Starter wallpapers"
                >
                  {starterList.map((w) => {
                    const selected = wallpaper === w.id;
                    return (
                      <div
                        key={w.id}
                        className={
                          "wallpaper-card" + (selected ? " is-selected" : "")
                        }
                      >
                        <button
                          type="button"
                          role="option"
                          aria-selected={selected}
                          aria-label={w.label}
                          title={w.label}
                          className="wallpaper-card-btn"
                          onClick={() => onWallpaperChange(w.id)}
                        >
                          <span
                            className="wallpaper-thumb-frame"
                            data-wallpaper-thumb={w.src ? undefined : w.id}
                          >
                            {w.src ? (
                              <img
                                src={w.src}
                                alt=""
                                className="wallpaper-thumb-img"
                              />
                            ) : (
                              <span className="wallpaper-default-label">
                                Default
                              </span>
                            )}
                          </span>
                          <span className="wallpaper-card-label">
                            {w.label}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <footer className="style-popover-foot">
            <input
              ref={fileInput}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif"
              className="sr-only"
              onChange={(e) => void handleUpload(e)}
            />
            <button
              type="button"
              className="style-foot-btn"
              disabled={uploading}
              onClick={() => fileInput.current?.click()}
            >
              <Upload size={13} />
              {uploading ? "Saving…" : "Upload Wallpaper"}
            </button>
            <button
              type="button"
              className="style-foot-btn"
              onClick={() => {
                setOpen(false);
                onOpenGallery();
              }}
            >
              <Sparkles size={13} />
              More Wallpapers
            </button>
          </footer>
        </section>
      )}
      <button
        ref={trigger}
        type="button"
        className="style-fab"
        data-tour="style-picker"
        aria-label="Wallpaper and style"
        title="Style & Wallpapers"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <ImageIcon size={20} strokeWidth={2} />
      </button>
    </div>
  );
}
