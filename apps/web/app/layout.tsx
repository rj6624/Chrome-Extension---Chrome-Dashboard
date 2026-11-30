import type { Metadata } from "next";
import Link from "next/link";
import "./site.css";
export const metadata: Metadata = {
  icons: { icon: "/mark.png" },
  title: {
    default: "Bookmark Workspace — Your local bookmark dashboard",
    template: "%s · Bookmark Workspace",
  },
  description:
    "Open a new tab to find and organize your bookmarks on this browser.",
  openGraph: {
    title: "Bookmark Workspace",
    description: "A local home for the links you keep.",
    type: "website",
  },
  robots: {
    index: process.env.VERCEL_ENV === "production",
    follow: process.env.VERCEL_ENV === "production",
  },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <Link className="brand" href="/">
            <img src="/mark.png" width="36" height="36" alt="" />
            Bookmark Workspace
          </Link>
          <nav>
            <Link href="/features">Features</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/faq">FAQ</Link>
            <Link className="btn" href="/account">
              Account
            </Link>
          </nav>
        </header>
        {children}
        <footer className="site-footer">
          <b>Bookmark Workspace</b>
          <nav>
            {["support", "privacy", "terms", "cancellation", "deletion"].map(
              (s) => (
                <Link key={s} href={"/" + s}>
                  {s[0].toUpperCase() + s.slice(1)}
                </Link>
              ),
            )}
          </nav>
        </footer>
      </body>
    </html>
  );
}
