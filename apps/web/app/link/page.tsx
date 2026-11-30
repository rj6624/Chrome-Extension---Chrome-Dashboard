"use client";
import { useState } from "react";
import { api } from "../account/Account";
export default function LinkAccount() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="reading">
      <h1>Link this Chrome profile</h1>
      <p>
        Verify your email in the sign-in tab, then return here to continue. The
        link gives this browser account access. Existing bookmarks stay in this
        profile.
      </p>
      <a
        className="btn"
        target="_blank"
        rel="noreferrer"
        href="/api/auth/signin?callbackUrl=%2Faccount"
      >
        Verify email
      </a>{" "}
      <button
        className="primary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const p = new URLSearchParams(location.search),
              d = await api(
                "extension/authorize",
                "POST",
                Object.fromEntries(p),
              );
            location.assign(d.redirect);
          } catch (e) {
            setError((e as Error).message);
            setBusy(false);
          }
        }}
      >
        Continue linking
      </button>
      {error && <p role="alert">{error}</p>}
    </main>
  );
}
