"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
type Account = {
  providerState: string;
  paidThrough: number | null;
  trialEndsAt: number | null;
  cancelScheduled: boolean;
  deletion: string | null;
  invoiceId: string | null;
  receipt: string | null;
};
type Device = { _id: string; linkedAt: string };
export async function api(path: string, method = "GET", body?: unknown) {
  const r = await fetch("/api/v1/" + path, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: method === "GET" ? {} : { "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const j = await r.json();
  if (!r.ok)
    throw Object.assign(Error(j.message ?? "Service unavailable"), {
      status: r.status,
    });
  return j;
}
export default function Account() {
  const [a, setAccount] = useState<Account>(),
    [devices, setDevices] = useState<Device[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(""),
    [login, setLogin] = useState(false);
  async function load() {
    const [a, d] = await Promise.all([api("account"), api("devices")]);
    setAccount(a);
    setDevices(d.devices);
    setLogin(false);
  }
  useEffect(() => {
    load().catch((e) => {
      setError(e.message);
      setLogin(e.status === 401);
    });
  }, []);
  async function action(path: string, method = "POST") {
    setBusy(true);
    try {
      await api(path, method, method === "POST" ? {} : undefined);
      setConfirm("");
      await load();
      setError("Changes saved.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="reading">
      <h1>Your account</h1>
      {error && (
        <p role="status" className="notice">
          {error}
        </p>
      )}
      {!a ? (
        <section>
          <p>
            Verify your email to manage your subscription and linked profiles.
          </p>
          <a className="primary" href="/api/auth/signin?callbackUrl=%2Faccount">
            Sign in with email
          </a>
        </section>
      ) : (
        <>
          <section>
            <h2>Subscription</h2>
            <dl>
              {[
                ["Billing status", a.providerState],
                [
                  "Paid through",
                  a.paidThrough
                    ? new Date(a.paidThrough).toLocaleString()
                    : "No verified payment",
                ],
                [
                  "Trial ends",
                  a.trialEndsAt
                    ? new Date(a.trialEndsAt).toLocaleString()
                    : "Activate in Chrome",
                ],
                [
                  "Renewal",
                  a.cancelScheduled
                    ? "Cancellation scheduled"
                    : "See billing status",
                ],
                ["Invoice reference", a.invoiceId ?? "None"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            {a.receipt && (
              <a href={a.receipt} rel="noreferrer" target="_blank">
                Open provider receipt
              </a>
            )}
            <div className="actions">
              <Link className="primary" href="/checkout">
                Monthly subscription
              </Link>
              <button
                disabled={busy}
                onClick={() => action("billing/reconcile")}
              >
                Check payment status
              </button>
              {!a.cancelScheduled &&
                !["none", "cancelled", "expired", "completed"].includes(
                  a.providerState,
                ) && (
                  <button onClick={() => setConfirm("billing/cancel")}>
                    Cancel renewal
                  </button>
                )}
            </div>
          </section>
          <section>
            <h2>Linked browser profiles</h2>
            <p>
              Your license follows the account. Each browser keeps its own
              bookmarks.
            </p>
            {devices.length ? (
              devices.map((d, i) => (
                <div className="device-row" key={d._id}>
                  <span>
                    Profile {i + 1} · {d._id.slice(-6)} · linked{" "}
                    {new Date(d.linkedAt).toLocaleDateString()}
                  </span>
                  <button onClick={() => setConfirm("devices/" + d._id)}>Revoke</button>
                </div>
              ))
            ) : (
              <p>No linked profiles.</p>
            )}
          </section>
          <section>
            <h2>Account removal</h2>
            <p>
              {a.deletion ??
                "Request billing cancellation and account deletion. Erase local bookmarks separately in the extension."}
            </p>
            <button onClick={() => setConfirm("account/deletion-request")}>
              Request deletion
            </button>{" "}
            <a className="btn" href="/api/auth/signout">
              Sign out
            </a>
          </section>
          {confirm && (
            <section className="notice">
              <h2>
                {confirm.startsWith("devices")
                  ? "Revoke this browser profile?"
                  : confirm.includes("deletion")
                    ? "Start account deletion?"
                    : "Cancel future renewal?"}
              </h2>
              <button
                disabled={busy}
                onClick={() =>
                  action(
                    confirm,
                    confirm.startsWith("devices") ? "DELETE" : "POST",
                  )
                }
              >
                Confirm
              </button>{" "}
              <button onClick={() => setConfirm("")}>Keep current settings</button>
            </section>
          )}
        </>
      )}
    </main>
  );
}
