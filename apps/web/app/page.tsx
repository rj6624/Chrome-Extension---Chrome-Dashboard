import Link from "next/link";
import fs from "node:fs";
import path from "node:path";
export default function Home() {
  const hasShot = fs.existsSync(
    path.join(process.cwd(), "public/workspace.png"),
  );
  return (
    <main className="landing">
      <section className="hero">
        <div>
          <span className="section-tag">A workspace for Chrome</span>
          <h1>
            Open a new tab.
            <br />
            Find your links.
          </h1>
          <p>
            Keep project links in boards, find them by name or note, and get
            back to work. Your bookmark collection stays in this browser.
          </p>
          <div className="actions">
            <Link
              className="primary"
              href={process.env.STORE_LISTING_URL || "/install"}
            >
              {process.env.STORE_LISTING_URL
                ? "Add to Chrome"
                : "Install the review build"}
            </Link>
            <Link className="btn" href="/pricing">
              See pricing
            </Link>
          </div>
          <small>72-hour trial · No card required</small>
        </div>
        <div className="index-art" aria-hidden="true">
          <i />
          <i />
          <i>
            <b>▮</b>
          </i>
        </div>
      </section>
      {hasShot && (
        <figure>
          <img
            src="/workspace.png"
            width="1280"
            height="800"
            alt="Bookmark Workspace running in Chrome"
          />
          <figcaption>The New Tab dashboard in Chrome</figcaption>
        </figure>
      )}
      <section className="tiles">
        {[
          [
            "Save a link",
            "Use the toolbar, a shortcut, or the page menu. Add notes and tags when you need them.",
          ],
          [
            "Organize a project",
            "Group links in spaces and boards. Preview a board before opening its links together.",
          ],
          [
            "Keep a copy",
            "Export a workspace JSON backup or bookmark HTML. Your saved links remain available for recovery after expiry.",
          ],
        ].map(([h, p]) => (
          <article key={h}>
            <h2>{h}</h2>
            <p>{p}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
