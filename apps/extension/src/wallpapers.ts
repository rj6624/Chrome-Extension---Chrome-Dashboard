export type WallpaperMode = "dark" | "light";
export type WallpaperCategory =
  | "Featured"
  | "Cars"
  | "Anime"
  | "Ethereal"
  | "Space";

export type WallpaperPreset = {
  id: string;
  label: string;
  mode: WallpaperMode;
  src?: string;
  category?: WallpaperCategory;
  tags?: string[];
  order?: number;
};

export type SavedWallpaper = {
  id: string;
  label: string;
  mode: WallpaperMode;
  src: string;
  source: "gallery" | "upload";
  addedAt: number;
};

export const DARK_WALLPAPERS: WallpaperPreset[] = [
  { id: "dark-default", label: "Default", mode: "dark" },
  {
    id: "dark-crimson-peak",
    label: "Crimson Peak",
    mode: "dark",
    src: "/wallpapers/dark-crimson-peak.webp",
    category: "Featured",
    tags: ["red", "mountain", "sunset", "crimson"],
    order: 10,
  },
  {
    id: "dark-desert-sun",
    label: "Desert Sun",
    mode: "dark",
    src: "/wallpapers/dark-desert-sun.webp",
    category: "Featured",
    tags: ["amber", "dunes", "desert", "sunset"],
    order: 9,
  },
  {
    id: "dark-amber-night",
    label: "Midnight Horizon",
    mode: "dark",
    src: "/wallpapers/dark-amber-night.webp",
    category: "Cars",
    tags: ["car", "coupe", "dusk", "asphalt"],
    order: 8,
  },
  {
    id: "dark-mono-mist",
    label: "Silver Mist",
    mode: "dark",
    src: "/wallpapers/dark-mono-mist.webp",
    category: "Ethereal",
    tags: ["monochrome", "ocean", "fog", "minimal"],
    order: 7,
  },
  {
    id: "dark-red-tide",
    label: "Red Horizon",
    mode: "dark",
    src: "/wallpapers/dark-red-tide.webp",
    category: "Space",
    tags: ["monolith", "portal", "scifi", "twilight"],
    order: 6,
  },
];

export const LIGHT_WALLPAPERS: WallpaperPreset[] = [
  { id: "light-default", label: "Default", mode: "light" },
  {
    id: "light-sakura-dawn",
    label: "Sakura Dawn",
    mode: "light",
    src: "/wallpapers/light-sakura-dawn.webp",
    category: "Featured",
    tags: ["sakura", "cherry", "spring", "blossom"],
    order: 10,
  },
  {
    id: "light-alabaster-dunes",
    label: "Alabaster Dunes",
    mode: "light",
    src: "/wallpapers/light-alabaster-dunes.webp",
    category: "Featured",
    tags: ["sand", "minimal", "cream", "desert"],
    order: 9,
  },
  {
    id: "light-alpine-mist",
    label: "Alpine Mist",
    mode: "light",
    src: "/wallpapers/light-alpine-mist.webp",
    category: "Ethereal",
    tags: ["mountains", "lake", "fjord", "mist"],
    order: 8,
  },
  {
    id: "light-coral-silk",
    label: "Coral Silk",
    mode: "light",
    src: "/wallpapers/light-coral-silk.webp",
    category: "Ethereal",
    tags: ["silk", "glass", "abstract", "coral"],
    order: 7,
  },
  {
    id: "light-sage-breeze",
    label: "Sage Breeze",
    mode: "light",
    src: "/wallpapers/light-sage-breeze.webp",
    category: "Featured",
    tags: ["hills", "meadow", "sage", "morning"],
    order: 6,
  },
];

export const GALLERY_ONLY_WALLPAPERS: WallpaperPreset[] = [
  {
    id: "gallery-digital-ocean",
    label: "Digital Ocean",
    mode: "dark",
    src: "/wallpapers/gallery-digital-ocean.webp",
    category: "Featured",
    tags: ["cyan", "wave", "mesh", "abstract"],
    order: 18,
  },
  {
    id: "gallery-synthwave-coupe",
    label: "Synthwave Sunset",
    mode: "dark",
    src: "/wallpapers/gallery-synthwave-coupe.webp",
    category: "Cars",
    tags: ["synthwave", "retro", "coupe", "neon", "car"],
    order: 17,
  },
  {
    id: "gallery-golden-beam",
    label: "Golden Beam",
    mode: "dark",
    src: "/wallpapers/gallery-golden-beam.webp",
    category: "Cars",
    tags: ["muscle", "car", "gold", "silhouette"],
    order: 16,
  },
  {
    id: "gallery-cosmic-nebula",
    label: "Cosmic Nebula",
    mode: "dark",
    src: "/wallpapers/gallery-cosmic-nebula.webp",
    category: "Space",
    tags: ["nebula", "stars", "galaxy", "space"],
    order: 15,
  },
  {
    id: "gallery-celestial-clouds",
    label: "Celestial Moon",
    mode: "dark",
    src: "/wallpapers/gallery-celestial-clouds.webp",
    category: "Ethereal",
    tags: ["moon", "clouds", "night", "silver"],
    order: 14,
  },
  {
    id: "gallery-anime-twilight",
    label: "Twilight Skyline",
    mode: "dark",
    src: "/wallpapers/gallery-anime-twilight.webp",
    category: "Anime",
    tags: ["anime", "sky", "clouds", "city", "sunset"],
    order: 13,
  },
  {
    id: "gallery-pastel-meadow",
    label: "Coastal Meadow",
    mode: "light",
    src: "/wallpapers/gallery-pastel-meadow.webp",
    category: "Anime",
    tags: ["anime", "clouds", "ocean", "meadow", "pastel"],
    order: 12,
  },
  {
    id: "gallery-pearl-aurora",
    label: "Pearl Aurora",
    mode: "light",
    src: "/wallpapers/gallery-pearl-aurora.webp",
    category: "Ethereal",
    tags: ["aurora", "prism", "pearl", "iridescent"],
    order: 11,
  },
  {
    id: "gallery-spring-valley",
    label: "Spring Valley",
    mode: "light",
    src: "/spring-valley.webp",
    category: "Anime",
    tags: ["spring", "blossom", "valley", "sakura"],
    order: 5,
  },
];

export const GALLERY_WALLPAPERS: WallpaperPreset[] = [
  ...GALLERY_ONLY_WALLPAPERS,
  ...DARK_WALLPAPERS.filter((w) => !!w.src),
  ...LIGHT_WALLPAPERS.filter((w) => !!w.src),
];

export const ALL_WALLPAPERS: WallpaperPreset[] = [
  ...DARK_WALLPAPERS,
  ...LIGHT_WALLPAPERS,
  ...GALLERY_ONLY_WALLPAPERS,
];

export const GALLERY_CATEGORIES: readonly ("All" | WallpaperCategory)[] = [
  "All",
  "Featured",
  "Cars",
  "Anime",
  "Ethereal",
  "Space",
];

export const DEFAULT_WALLPAPER: Record<WallpaperMode, string> = {
  dark: "dark-default",
  light: "light-default",
};

const SAVED_KEY = "savedWallpapers";
const MAX_SAVED_WALLPAPERS = 16;

export async function loadSavedWallpapers(): Promise<SavedWallpaper[]> {
  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      const res = await chrome.storage.local.get(SAVED_KEY);
      if (Array.isArray(res[SAVED_KEY])) return res[SAVED_KEY] as SavedWallpaper[];
    }
  } catch {}
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as SavedWallpaper[]) : [];
  } catch {
    return [];
  }
}

async function persistSavedWallpapers(list: SavedWallpaper[]): Promise<void> {
  const trimmed = list.slice(0, MAX_SAVED_WALLPAPERS);
  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      await chrome.storage.local.set({ [SAVED_KEY]: trimmed });
      return;
    }
  } catch {}
  localStorage.setItem(SAVED_KEY, JSON.stringify(trimmed));
}

export async function saveGalleryWallpaper(
  preset: WallpaperPreset,
): Promise<{ entry: SavedWallpaper; list: SavedWallpaper[] }> {
  const current = await loadSavedWallpapers();
  const existing = current.find((item) => item.id === preset.id);
  if (existing) return { entry: existing, list: current };
  const entry: SavedWallpaper = {
    id: preset.id,
    label: preset.label,
    mode: preset.mode,
    src: preset.src ?? "",
    source: "gallery",
    addedAt: Date.now(),
  };
  const next = [entry, ...current].slice(0, MAX_SAVED_WALLPAPERS);
  await persistSavedWallpapers(next);
  return { entry, list: next };
}

export async function removeSavedWallpaper(
  id: string,
): Promise<SavedWallpaper[]> {
  const current = await loadSavedWallpapers();
  const next = current.filter((item) => item.id !== id);
  await persistSavedWallpapers(next);
  return next;
}

export async function uploadWallpaperFile(
  file: File,
  mode: WallpaperMode,
): Promise<{ entry: SavedWallpaper; list: SavedWallpaper[] }> {
  if (!file.type.startsWith("image/")) {
    throw Error("Select an image file (PNG, JPG, WebP, or AVIF).");
  }
  if (file.size > 20 * 1024 * 1024) {
    throw Error("Wallpaper image must be under 20 MB.");
  }

  const dataUrl = await compressImageToWebP(file);
  const label =
    file.name
      .replace(/\.[^.]+$/, "")
      .replace(/[-_]+/g, " ")
      .trim()
      .slice(0, 40) || "Custom Wallpaper";
  const entry: SavedWallpaper = {
    id: "custom-" + crypto.randomUUID(),
    label,
    mode,
    src: dataUrl,
    source: "upload",
    addedAt: Date.now(),
  };
  const current = await loadSavedWallpapers();
  const next = [entry, ...current].slice(0, MAX_SAVED_WALLPAPERS);
  await persistSavedWallpapers(next);
  return { entry, list: next };
}

async function compressImageToWebP(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error("Could not read this image file."));
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(Error("Could not decode this image file."));
    el.src = dataUrl;
  });
  const maxW = 1920;
  const maxH = 1080;
  const scale = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight);
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Could not process image.");
  ctx.drawImage(img, 0, 0, width, height);
  const webp = canvas.toDataURL("image/webp", 0.85);
  return webp.startsWith("data:image/webp")
    ? webp
    : canvas.toDataURL("image/jpeg", 0.86);
}

export function resolveWallpaper(
  id: string,
  mode: WallpaperMode,
  saved: SavedWallpaper[],
): { id: string; mode: WallpaperMode; src?: string } {
  const fromSaved = saved.find((w) => w.id === id);
  if (fromSaved) return { id: fromSaved.id, mode: fromSaved.mode, src: fromSaved.src };
  const fromCatalog = ALL_WALLPAPERS.find((w) => w.id === id);
  if (fromCatalog) {
    return {
      id: fromCatalog.id,
      mode: fromCatalog.mode,
      src: fromCatalog.src,
    };
  }
  const fallbackId = DEFAULT_WALLPAPER[mode];
  return { id: fallbackId, mode };
}
