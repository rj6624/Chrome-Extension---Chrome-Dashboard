import { useEffect, useState } from "react";
import {
  Aperture,
  AudioLines,
  Blocks,
  BookOpen,
  Bot,
  Camera,
  CheckSquare,
  Cloud,
  CodeXml,
  Dribbble,
  Feather,
  Figma,
  FileText,
  Github,
  Globe,
  HardDrive,
  Layers,
  Mail,
  MessageCircle,
  PenTool,
  Play,
  ShoppingBag,
  Slack,
  Sparkles,
  StickyNote,
  Trello,
  Tv,
  Video,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

function PinterestMark() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12.2 2C6.8 2 4 5.6 4 9.5c0 2 .9 3.9 2.4 4.6.2.1.4 0 .5-.3l.3-1.2c.1-.2 0-.4-.1-.6-.5-.6-.8-1.4-.8-2.4 0-2.6 2-5 5.4-5 2.9 0 4.6 1.8 4.6 4.4 0 3.2-1.5 5.7-3.6 5.7-1.1 0-2-.9-1.7-2.1.3-1.4.9-2.8.9-3.8 0-.9-.5-1.6-1.5-1.6-1.2 0-2.1 1.2-2.1 2.8 0 1 .3 1.7.3 1.7L7.3 18c-.4 1.6-.1 3.6 0 3.8.1.1.2.1.2 0 .1-.1 1.5-1.9 2-3.7.1-.5.8-3.1.8-3.1.4.8 1.5 1.4 2.7 1.4 3.6 0 6.1-3.3 6.1-7.6C19.1 5.1 16.1 2 12.2 2z" />
    </svg>
  );
}

type SiteSpec = [string, LucideIcon | (() => JSX.Element) | string];

// Bundled marks and local Chrome _favicon/ cache avoid external network requests.
const sites: Record<string, SiteSpec> = {
  "github.com": ["ink", Github],
  "gitlab.com": ["orange", CodeXml],
  "developer.mozilla.org": ["ink", CodeXml],
  "stackoverflow.com": ["orange", Layers],
  "figma.com": ["coral", Figma],
  "dribbble.com": ["pink", Dribbble],
  "behance.net": ["blue", "Bē"],
  "pinterest.com": ["red", PinterestMark],
  "youtube.com": ["red", Play],
  "youtu.be": ["red", Play],
  "open.spotify.com": ["green", AudioLines],
  "spotify.com": ["green", AudioLines],
  "netflix.com": ["red", Tv],
  "twitch.tv": ["violet", Tv],
  "amazon.com": ["orange", ShoppingBag],
  "amazon.in": ["orange", ShoppingBag],
  "fonts.google.com": ["blue", "F"],
  "calendar.google.com": ["blue", "31"],
  "mail.google.com": ["red", Mail],
  "gmail.com": ["red", Mail],
  "docs.google.com": ["blue", FileText],
  "drive.google.com": ["green", HardDrive],
  "keep.google.com": ["orange", StickyNote],
  "meet.google.com": ["green", Video],
  "gemini.google.com": ["blue", Sparkles],
  "google.com": ["blue", "G"],
  "chatgpt.com": ["ink", Bot],
  "openai.com": ["ink", Bot],
  "claude.ai": ["orange", Sparkles],
  "anthropic.com": ["orange", Sparkles],
  "perplexity.ai": ["aqua", Sparkles],
  "midjourney.com": ["ink", Aperture],
  "notion.so": ["ink", "N"],
  "notion.com": ["ink", "N"],
  "linear.app": ["violet", Aperture],
  "read.cv": ["ink", Feather],
  "trello.com": ["blue", Trello],
  "slack.com": ["plum", Slack],
  "discord.com": ["violet", MessageCircle],
  "zoom.us": ["blue", Video],
  "teams.microsoft.com": ["violet", Video],
  "x.com": ["ink", "X"],
  "twitter.com": ["ink", "X"],
  "instagram.com": ["pink", Camera],
  "linkedin.com": ["blue", "in"],
  "reddit.com": ["coral", "r"],
  "threads.net": ["ink", "@"],
  "dropbox.com": ["blue", Cloud],
  "onedrive.live.com": ["blue", Cloud],
  "icloud.com": ["aqua", Cloud],
  "evernote.com": ["green", StickyNote],
  "obsidian.md": ["violet", "O"],
  "todoist.com": ["red", CheckSquare],
  "ticktick.com": ["blue", CheckSquare],
  "any.do": ["blue", CheckSquare],
  "coolors.co": ["blue", "Co"],
  "unsplash.com": ["ink", Aperture],
  "excalidraw.com": ["violet", PenTool],
  "css-tricks.com": ["orange", CodeXml],
  "web.dev": ["blue", Blocks],
  "react.dev": ["aqua", CodeXml],
  "tailwindcss.com": ["aqua", CodeXml],
  "vercel.com": ["ink", "▲"],
  "netlify.com": ["aqua", Blocks],
  "cloudflare.com": ["orange", Cloud],
  "wikipedia.org": ["ink", "W"],
  "archive.org": ["ink", BookOpen],
};

const colors = [
  "ink",
  "blue",
  "violet",
  "aqua",
  "green",
  "coral",
  "plum",
  "orange",
];

const genericPrefixes = new Set([
  "www",
  "m",
  "mobile",
  "app",
  "web",
  "docs",
  "help",
  "support",
  "blog",
  "news",
  "mail",
  "portal",
  "auth",
  "account",
  "accounts",
  "in",
  "en",
  "us",
  "uk",
  "de",
  "fr",
  "es",
  "it",
  "jp",
  "au",
  "ca",
  "br",
  "sg",
  "ae",
]);

const multiPartTlds = new Set([
  "co.uk",
  "org.uk",
  "ac.uk",
  "co.in",
  "org.in",
  "net.in",
  "ac.in",
  "gov.in",
  "com.au",
  "org.au",
  "co.jp",
  "com.br",
  "co.nz",
  "co.za",
]);

function findKnownSite(host: string): SiteSpec | undefined {
  const parts = host.split(".").filter(Boolean);
  for (let i = 0; i <= Math.max(0, parts.length - 2); i++) {
    const match = sites[parts.slice(i).join(".")];
    if (match) return match;
  }
  return undefined;
}

function extractMonogram(host: string): string {
  const parts = host.split(".").filter(Boolean);
  const lastTwo = parts.slice(-2).join(".");
  const minKeep = multiPartTlds.has(lastTwo) ? 3 : 2;
  let i = 0;
  while (parts.length - i > minKeep && genericPrefixes.has(parts[i])) {
    i++;
  }
  const label = parts[i] ?? host;
  return (label.charAt(0) || "?").toUpperCase();
}

const faviconCache = new Map<string, string | null>();
const pendingLookups = new Map<string, Promise<string | null>>();
let fallbackProbe: Promise<Uint8Array | null> | undefined;

function buildFaviconUrl(pageUrl: string): string {
  return chrome.runtime.getURL(
    "/_favicon/?pageUrl=" + encodeURIComponent(pageUrl) + "&size=32",
  );
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function getFallbackBytes(): Promise<Uint8Array | null> {
  if (!fallbackProbe) {
    fallbackProbe = fetch(buildFaviconUrl("https://favicon-fallback-probe.invalid/"))
      .then(async (res) =>
        res.ok ? new Uint8Array(await res.arrayBuffer()) : null,
      )
      .catch(() => null);
  }
  return fallbackProbe;
}

async function probeFaviconCandidate(
  pageUrl: string,
): Promise<string | null> {
  const endpoint = buildFaviconUrl(pageUrl);
  try {
    const [fallback, res] = await Promise.all([
      getFallbackBytes(),
      fetch(endpoint),
    ]);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.length) return null;
    if (fallback && bytesEqual(bytes, fallback)) return null;
    return endpoint;
  } catch {
    return null;
  }
}

function canQueryChromeFavicon(): boolean {
  return (
    typeof chrome !== "undefined" &&
    typeof chrome.runtime?.getURL === "function" &&
    typeof fetch === "function"
  );
}

function normalizeUrlKey(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}

function resolveChromeFavicon(rawUrl?: string): Promise<string | null> | null {
  const key = normalizeUrlKey(rawUrl);
  if (!key || !canQueryChromeFavicon()) return null;
  if (faviconCache.has(key)) return null;
  const inflight = pendingLookups.get(key);
  if (inflight) return inflight;

  const parsed = new URL(key);
  const work = (async () => {
    const originRoot = parsed.origin + "/";
    const exact = await probeFaviconCandidate(key);
    let resolved = exact;
    if (!resolved && originRoot !== key) {
      resolved = faviconCache.has(originRoot)
        ? (faviconCache.get(originRoot) ?? null)
        : await probeFaviconCandidate(originRoot);
      if (!faviconCache.has(originRoot)) {
        if (faviconCache.size > 5000) faviconCache.clear();
        faviconCache.set(originRoot, resolved);
      }
    }
    if (faviconCache.size > 5000) faviconCache.clear();
    faviconCache.set(key, resolved);
    pendingLookups.delete(key);
    return resolved;
  })();
  pendingLookups.set(key, work);
  return work;
}

export function SiteMark({ domain, url }: { domain: string; url?: string }) {
  const cacheKey = normalizeUrlKey(url);
  const [faviconSrc, setFaviconSrc] = useState<string | null>(() =>
    cacheKey ? (faviconCache.get(cacheKey) ?? null) : null,
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!cacheKey) {
      setFaviconSrc(null);
      return;
    }
    if (faviconCache.has(cacheKey)) {
      setFaviconSrc(faviconCache.get(cacheKey) ?? null);
      return;
    }
    setFaviconSrc(null);
    let active = true;
    const req = resolveChromeFavicon(cacheKey);
    if (!req) return;
    void req.then((src) => {
      if (active) setFaviconSrc(src);
    });
    return () => {
      active = false;
    };
  }, [cacheKey]);

  if (faviconSrc && !failed) {
    return (
      <span aria-hidden="true" className="site-mark has-favicon">
        <img
          src={faviconSrc}
          alt=""
          className="site-favicon site-mark-img"
          onError={() => {
            if (cacheKey) faviconCache.set(cacheKey, null);
            setFailed(true);
          }}
        />
      </span>
    );
  }

  const host = domain.toLowerCase().replace(/^www\./, "");
  const known = findKnownSite(host);
  const color =
    known?.[0] ??
    colors[
      (Array.from(host).reduce(
        (hash, ch) => (hash * 31 + ch.charCodeAt(0)) | 0,
        0,
      ) >>>
        0) &
        7
    ];
  const Icon =
    known?.[1] ??
    (host === "unsupported url" ? Globe : extractMonogram(host));
  return (
    <span aria-hidden="true" className={"site-mark " + color}>
      {typeof Icon === "string" ? (
        Icon
      ) : (
        <Icon size={13} strokeWidth={2.3} />
      )}
    </span>
  );
}
