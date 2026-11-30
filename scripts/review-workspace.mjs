import { randomUUID } from "node:crypto";
import { fixture } from "./fixtures.mjs";

// Sample bookmarks are imported into the disposable review profile only.
const pages = {
  Main: {
    Inbox: [
      ["Calendar", "calendar.google.com"], ["Gmail", "mail.google.com"], ["Google Drive", "drive.google.com"],
      ["Notion", "notion.so"], ["Linear", "linear.app"], ["Slack", "slack.com"],
    ],
    "Design Studio": [
      ["Figma", "figma.com"], ["Dribbble", "dribbble.com"], ["Behance", "behance.net"],
      ["Google Fonts", "fonts.google.com"], ["Coolors", "coolors.co"], ["Unsplash", "unsplash.com"],
      ["The Brand Identity", "the-brandidentity.com"], ["Awwwards", "awwwards.com"],
    ],
    Development: [
      ["GitHub", "github.com"], ["MDN Web Docs", "developer.mozilla.org"], ["React", "react.dev"],
      ["web.dev", "web.dev"], ["CSS-Tricks", "css-tricks.com"], ["Stack Overflow", "stackoverflow.com"],
    ],
    "Reading List": [
      ["A List Apart", "alistapart.com"], ["Smashing Magazine", "smashingmagazine.com"],
      ["Nielsen Norman Group", "nngroup.com"], ["Internet Archive", "archive.org"],
      ["Wikipedia", "wikipedia.org"],
    ],
    "Tools & Utilities": [
      ["Excalidraw", "excalidraw.com"], ["Trello", "trello.com"], ["Photopea", "photopea.com"],
      ["Can I use", "caniuse.com"], ["Squoosh", "squoosh.app"], ["Regex101", "regex101.com"],
    ],
    "Music & Video": [
      ["Spotify", "open.spotify.com"], ["YouTube", "youtube.com"], ["Bandcamp", "bandcamp.com"],
    ],
  },
  Work: {
    "Project Desk": [["Asana", "asana.com"], ["Miro", "miro.com"], ["Dropbox", "dropbox.com"]],
    Documentation: [["TypeScript Handbook", "typescriptlang.org/docs"], ["Chrome for Developers", "developer.chrome.com/docs"]],
  },
  Personal: {
    Explore: [["OpenStreetMap", "openstreetmap.org"], ["Wikivoyage", "wikivoyage.org"]],
    Recipes: [["Smitten Kitchen", "smittenkitchen.com"], ["Serious Eats", "seriouseats.com"]],
  },
};
export function reviewWorkspace() {
  const backup = fixture(0);
  const original = backup.boards[0];
  for (const [pageIndex, [name, boards]] of Object.entries(pages).entries()) {
    const space = pageIndex === 0 ? backup.spaces[0] : { ...backup.spaces[0], id: randomUUID(), name, position: pageIndex };
    if (pageIndex) backup.spaces.push(space);
    for (const [boardIndex, [title, sites]] of Object.entries(boards).entries()) {
      const board = title === "Inbox" ? original : { ...original, id: randomUUID(), spaceId: space.id, name: title, position: boardIndex };
      if (board !== original) backup.boards.push(board);
      for (const [index, [title, domain]] of sites.entries()) {
        backup.bookmarks.push({ id: randomUUID(), boardId: board.id, title, url: "https://" + domain + "/", note: "", tags: [], favorite: false,
          source: "workspace", position: index, createdAt: board.createdAt, updatedAt: board.updatedAt, revision: 1, deletedAt: null });
      }
    }
  }
  return backup;
}
