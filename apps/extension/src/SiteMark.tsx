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
  Slack,
  Sparkles,
  StickyNote,
  Trello,
  Video,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

// Bundled marks avoid a network request for every private bookmark.
const sites: Record<string, [string, LucideIcon | string]> = {
  "github.com": ["ink", Github],
  "developer.mozilla.org": ["ink", CodeXml],
  "figma.com": ["coral", Figma],
  "dribbble.com": ["pink", Dribbble],
  "youtube.com": ["red", Play],
  "open.spotify.com": ["green", AudioLines],
  "fonts.google.com": ["blue", "F"],
  "calendar.google.com": ["blue", "31"],
  "mail.google.com": ["red", Mail],
  "docs.google.com": ["blue", FileText],
  "drive.google.com": ["green", HardDrive],
  "keep.google.com": ["orange", StickyNote],
  "meet.google.com": ["green", Video],
  "chatgpt.com": ["ink", Bot],
  "openai.com": ["ink", Bot],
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
export function SiteMark({ domain }: { domain: string }) {
  const host = domain.toLowerCase().replace(/^www\./, "");
  const known = sites[host] ?? sites[host.split(".").slice(-2).join(".")];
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
    (host === "unsupported url" ? Globe : host.charAt(0).toUpperCase());
  return (
    <span aria-hidden="true" className={"site-mark " + color}>
      {typeof Icon === "string" ? Icon : <Icon size={13} strokeWidth={2.3} />}
    </span>
  );
}
