"use client";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { api } from "../account/Account";
type Proof = {
  razorpay_payment_id: string;
  razorpay_signature: string;
  razorpay_subscription_id: string;
};
type Checkout = new (opts: {
  key: string;
  subscription_id: string;
  name: string;
  handler: (p: Proof) => void;
  modal: { ondismiss: () => void };
}) => { open: () => void; on: (event: string, fn: () => void) => void };
declare global {
  interface Window {
    Razorpay?: Checkout;
  }
}
async function sdk() {
  if (window.Razorpay) return window.Razorpay;
  await new Promise<void>((ok, no) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => ok();
    s.onerror = () => no(Error("Could not load secure checkout."));
    document.head.append(s);
  });
  if (!window.Razorpay) throw Error("Checkout unavailable");
  return window.Razorpay;
}
export default function CheckoutPage() {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [terms, setTerms] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function start() {
    setBusy(true);
    try {
      const s = await api("billing/checkout", "POST", {});
      if (!["created", "authenticated"].includes(s.status)) {
        setMessage("An existing subscription is available in your account.");
        setBusy(false);
        return;
      }
      const R = await sdk(),
        r = new R({
          key: s.key,
          subscription_id: s.id,
          name: "Bookmark Workspace",
          modal: {
            ondismiss: () => {
              setBusy(false);
              setMessage("Checkout closed. See your account for payment status.");
            },
          },
          handler: async (p) => {
            try {
              const result = await api("billing/verify", "POST", p);
              if (result.paidThrough > Date.now()) {
                setMessage("Payment verified. Use Verify now in extension Settings.");
                return;
              }
              setMessage("Authorization received. Waiting for a verified paid period.");
              for (let i = 0; i < 5 && alive.current; i++) {
                await new Promise((ok) => setTimeout(ok, 3000));
                if (!alive.current) break;
                const status = await api("billing/status");
                if (status.paidThrough > Date.now()) {
                  setMessage("Payment verified. Use Verify now in extension Settings.");
                  return;
                }
              }
            } catch (e) {
              setMessage((e as Error).message);
            } finally {
              setBusy(false);
            }
          },
        });
      r.on("payment.failed", () => {
        setBusy(false);
        setMessage("Payment failed. Check your account before retrying.");
      });
      r.open();
    } catch (e) {
      setMessage((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <main className="reading">
      <h1>Monthly subscription</h1>
      <section>
        <h2>US$1 per calendar month</h2>
        <p>
          Your paid month starts at checkout, including during an active trial.
          Renewal continues monthly for up to 120 charges under this mandate.
          Cancel future renewal in Account. Existing verified coverage lasts
          through its paid-through date.
        </p>
        <p>
          Tax presentation requires merchant review before launch. Review the
          total shown by Razorpay before authorizing.
        </p>
        <label>
          <input
            type="checkbox"
            checked={terms}
            onChange={(e) => setTerms(e.target.checked)}
          />{" "}
          I authorize recurring monthly billing under the{" "}
          <Link href="/terms">terms</Link> and{" "}
          <Link href="/cancellation">cancellation policy</Link>.
        </label>
        <div className="actions">
          <button className="primary" disabled={!terms || busy} onClick={start}>
            {busy ? "Waiting for confirmation…" : "Continue to Razorpay"}
          </button>
          <Link className="btn" href="/account">
            Account status
          </Link>
        </div>
        {message && <p role="status">{message}</p>}
        <a href="/api/auth/signin?callbackUrl=%2Fcheckout">
          Sign in with verified email
        </a>
      </section>
    </main>
  );
}
