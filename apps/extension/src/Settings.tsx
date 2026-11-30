import React, { useEffect, useState } from "react";
import { prefs, erase, snapshots, checkedSnapshot, type Data } from "./db";
import { download } from "./transfer";
import { accountAction, pricingEnabled } from "./license";
import { portal } from "./config";
import { usage, consent } from "./usage";
import { exportFile } from "./ImportDialog";
import { type Prefs } from "@workspace/domain";
export function Settings({
  data,
  label,
  report,
  activeMode,
  onThemeChoice,
  onGuide,
  onTour,
}: {
  data: Data;
  label: string;
  report: (s: string) => void;
  activeMode?: "dark" | "light";
  onThemeChoice?: (theme: Prefs["theme"]) => void;
  onGuide?: () => void;
  onTour?: () => void;
}) {
  const [opted, setOptedIn] = useState(false);
  useEffect(() => {
    void usage().then((s) => setOptedIn(s.enabled));
  }, []);
  const [confirmation, setConfirmation] = useState(""),
    [copies, setCopies] = useState<Awaited<ReturnType<typeof snapshots>>>([]);
  useEffect(() => {
    snapshots()
      .then(setCopies)
      .catch((e) => report(e.message));
  }, [data]);
  const run = (f: () => Promise<unknown>, msg?: string) =>
    void f()
      .then(() => msg && report(msg))
      .catch((e) => report(e.message));
  const choice = (
    name: "theme" | "view" | "density" | "accent",
    options: readonly [string, string][],
  ) => {
    const val =
      name === "theme" && data.preferences.theme === "system" && activeMode
        ? activeMode
        : data.preferences[name];
    return (
      <label key={name}>
        {name[0].toUpperCase() + name.slice(1)}
        <select
          value={val}
          onChange={(e) => {
            const next = e.target.value;
            if (name === "theme") onThemeChoice?.(next as Prefs["theme"]);
            run(() => prefs({ [name]: next } as Partial<Prefs>));
          }}
        >
          {options.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
      </label>
    );
  };
  return (
    <div className="settings">
      <section>
        <div className="section-heading-row">
          <h2>{pricingEnabled ? "Account & access" : "Pricing & plans"}</h2>
          {!pricingEnabled && (
            <span className="coming-soon-badge">Coming soon</span>
          )}
        </div>
        {pricingEnabled ? (
          <>
            <p>
              {label}. This workspace belongs to the current browser profile.
              Switching accounts keeps its local bookmarks.
            </p>
            <div className="actions">
              <button
                onClick={() =>
                  run(() => accountAction("activate"), "Account linked")
                }
              >
                Link account
              </button>
              <button
                onClick={() =>
                  run(() => accountAction("verify"), "Access checked")
                }
              >
                Verify now
              </button>
              <a
                className="button"
                href={portal("/account")}
                target="_blank"
                rel="noreferrer"
              >
                Manage subscription
              </a>
              <button
                onClick={() => run(() => accountAction("logout"), "Signed out")}
              >
                Sign out
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              {label}. No trial or subscription is required right now—all
              implemented features below are unlocked locally on this browser.
              Paid plans and account billing are coming soon.
            </p>
            <ul className="coming-soon-features">
              <li>Pages (Spaces), boards, and drag-and-drop organization</li>
              <li>Add, edit, favorite, tag, duplicate, and quick-save links</li>
              <li>Instant offline search (Ctrl+K), filters, and Grid/List views</li>
              <li>Dark & Light themes with custom Style & Wallpaper collections</li>
              <li>Open tabs capture, Chrome bookmarks view, and Privacy blur mode</li>
              <li>JSON & HTML import/export, Trash undo, and recovery snapshots</li>
            </ul>
            <div className="actions">
              <button type="button" disabled>
                Pricing plans · Coming soon
              </button>
            </div>
          </>
        )}
      </section>
      <section>
        <h2>Appearance</h2>
        <div className="choices">
          {choice("theme", [
            ["system", "System"],
            ["light", "Light"],
            ["dark", "Dark"],
          ])}
          {choice("view", [
            ["grid", "Grid"],
            ["list", "List"],
          ])}
          {choice("density", [
            ["comfortable", "Comfortable"],
            ["compact", "Compact"],
          ])}
          {choice("accent", [
            ["moss", "Crimson (Default)"],
            ["blue", "Cobalt Blue"],
            ["plum", "Royal Plum"],
          ])}
        </div>
      </section>
      <section>
        <h2>Backup & recovery</h2>
        <p>
          Download a JSON backup to keep spaces, boards, notes, tags and Trash.
          Removing this extension or browser profile can erase these local
          records.
        </p>
        <div className="actions">
          <button onClick={() => run(() => exportFile("json"))}>
            Export JSON backup
          </button>
          <button onClick={() => run(() => exportFile("html"))}>
            Export bookmark HTML
          </button>
          {copies.map((s) => (
            <button
              key={s.id}
              onClick={() =>
                run(async () =>
                  download("workspace-recovery.json", checkedSnapshot(s)),
                )
              }
            >
              Download snapshot · {new Date(s.createdAt).toLocaleString()}
            </button>
          ))}
        </div>
      </section>
      <section>
        <h2>Usage measurement</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={opted}
            onChange={(e) => {
              const enabled = e.target.checked;
              run(async () => {
                await consent(enabled);
                setOptedIn(enabled);
              });
            }}
          />
          Share optional usage milestones
        </label>
        <p>
          Send the first activation, save, search and project launch as action
          names. No bookmark details or search text are included. Events expire
          after 90 days. Turning this off clears pending events.
        </p>
      </section>
      <section>
        <h2>Onboarding &amp; quick tour</h2>
        <p>
          Review workspace shortcuts and features anytime, or step through the
          interactive tour (Ctrl+K to search, double-click board titles to open
          all links, drag &amp; drop to organize).
        </p>
        <div className="actions">
          {onGuide && (
            <button type="button" onClick={onGuide}>
              Open welcome guide
            </button>
          )}
          {onTour && (
            <button type="button" className="primary" onClick={onTour}>
              Take quick tour
            </button>
          )}
        </div>
      </section>
      <section>
        <h2>Chrome & shortcuts</h2>
        <p>
          New tabs open this dashboard. At startup Chrome follows your startup
          setting. Restored sessions and custom startup pages can open
          elsewhere. Incognito uses Chrome’s own New Tab page.
        </p>
        <div className="actions">
          <button
            onClick={() =>
              void chrome.tabs.create({ url: "chrome://extensions/shortcuts" })
            }
          >
            Configure quick-save shortcut
          </button>
          <a
            className="button"
            href={portal("/support")}
            target="_blank"
            rel="noreferrer"
          >
            Support and troubleshooting
          </a>
        </div>
      </section>
      <section>
        <h2>Erase this local workspace</h2>
        <p>
          This permanently erases this profile’s app bookmarks, settings and
          recovery snapshots. Native bookmarks and your subscription are
          separate. Export first.
        </p>
        <div className="erase-row">
          <label>
            Type ERASE to confirm
            <input value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
          </label>
          <button
            className="danger"
            disabled={confirmation !== "ERASE"}
            onClick={() =>
              run(async () => {
                await erase(confirmation);
                setConfirmation("");
              }, "Local workspace erased")
            }
          >
            Erase local data
          </button>
        </div>
      </section>
    </div>
  );
}
