# Architecture and decisions

## Ownership and data flow

The packaged MV3 extension owns the dashboard. Its New Tab override, toolbar popup and options page share an origin and a local IndexedDB database. The suspendable service worker registers Chrome events synchronously, handles account linking, registers installation metadata, saves context-menu links and schedules verification. No content script or remote executable code is part of the extension.

| Source or destination | Data | Boundary |
| --- | --- | --- |
| Chrome bookmark API | Native tree, folder names and URLs | Optional permission. Read-only, refreshed on open and change. Drop derived rows and rebuild the in-memory index after revocation |
| Local IndexedDB | Spaces, boards, bookmarks, notes, tags, preferences, Trash and recovery snapshots | Current browser profile. Explicit import creates copies. Export stays available after expiry |
| Trusted chrome.storage.local | Random installation ID, recorded install time, installation proof, session credentials, signed license and verification schedule | Extension contexts only. Browser profile storage is not an OS credential vault |
| Web worker | Rebuildable title, URL, tags, note, board and space search index | In memory. Queries and results never go to the server |
| Licensing API | Installation proof, random PKCE values, one-time codes, account/device associations and signed trial/paid claims | HTTPS. No endpoint accepts a bookmark collection |
| MongoDB | Account, subscription, verified periods, sessions, usage consent milestones and minimal operational records | Server-only Node.js driver with bounded pools. Auth.js uses a separate bounded adapter pool |
| Resend / Razorpay | Verified-email delivery / authorized recurring billing | Credentials are server-only. Checkout JavaScript is loaded only on the website when the user elects checkout |

## Editing, search and recovery

A bookmark belongs to one board and a board to one space. Built-in Inbox and its parent have stable UUIDs. Locally created records use random UUIDs and carry timestamps, position and revision. Related writes are atomic. Cross-tab notification triggers a fresh authoritative read. Edits compare the revision inside the write transaction. The second stale editor keeps its draft and receives a conflict message.

Only HTTP and HTTPS are launchable. URL comparison uses the browser URL parser and preserves path case, query and fragment. HTML import parses an inert syntax tree. Source limits are 25 MiB, 100,000 bookmark records, 128 levels of HTML nesting, 500 title characters, 8,192 URL characters, 10,000 note characters, and 50 tags of 64 characters each. Data exceeding a safeguard fails validation. Unsupported links are retained for export. HTML carries unsupported URLs as inert attributes. JSON is the full-fidelity backup format.

Search runs off the rendering thread. The review implementation ranks exact titles, prefixes and near title words. WXT uses MiniSearch with field boosts and exact-title priority. Up to 80 cards render at a time before the user asks for more. Browser storage quotas and hardware affect practical capacity.

The WXT/Dexie and native IndexedDB paths share the same physical database, key paths and migration contract. Dexie versions 0.1 and 0.2 correspond to native database versions 1 and 2. A failed upgrade rolls back through IndexedDB. Never erase the database in response to an upgrade exception. Export JSON from the last working version before a rollout. Restore validates relationships, snapshots the current state, and writes a merge or replacement atomically. A replace preserves source IDs and preferences. A merge remaps colliding group IDs and offers duplicate handling.

## Identity and trial

Registration records the earlier of the server registration time and the local install time, then adds 72 elapsed hours. An offline original installation date cannot be proven by the server. An existing installation record cannot be updated into a new trial. A 256-bit installation proof protects re-registration. A short-lived bootstrap secret authorizes final code exchange.

The website uses the maintained Auth.js v4 email sign-in API and MongoDB adapter. Email links expire in ten minutes. Auth.js owns CSRF and session cookies. The provider adapter supports a different email delivery implementation. When the verified user confirms linking, the server issues a hashed one-time authorization code bound to installation, S256 challenge and exact chromiumapp.org redirect. The extension checks random state. Access and refresh tokens travel in the response body.

A MongoDB transaction consumes the code, compares bootstrap proof, serializes profile allocation on the account’s trial record, preserves the earliest applicable expiry, and issues a profile session. At most three active profile sessions are permitted. Access credentials last 15 minutes. Refresh credentials rotate atomically and cannot exceed the original 30-day session limit. If a worker is terminated after server-side rotation and before storing the response, relinking recovers the session. Sign-out clears local credentials and keeps the workspace. Device revocation is owner-scoped.

| Verified state | Editing policy |
| --- | --- |
| Provisional or unactivated | Onboarding, help and local recovery |
| Active trial | Full use until its signed original boundary |
| Checkout pending | Preserve existing verified trial or paid access |
| Active or cancellation scheduled | Full use through verified paid coverage, subject to cached verification |
| Failed renewal | Preserve already-paid time. Return to recovery at the boundary |
| Expired, revoked, wrong profile, unrecognized signature or clock rollback | Read/open/export available. Mutation services and project launch require valid access |

ES256 verification checks issuer, audience, key ID, installation ID, algorithm, time and claims. Paid caches expire at the earlier of seven days and paid-through. Trial caches end at the earlier trial deadline. Cached offline access can outlast a server revocation until the token expires. Ordinary active use needs at most one scheduled verification per day. Network failures back off without discarding still-valid signed access.

## Threat model and limits

- Treat imported HTML, titles, notes and URLs as untrusted. Parse without rendering, render plain text, escape exports and check launch schemes at use.
- Restrict API requests to validated shapes. Enforce payload limits, strict callback origins, durable rate windows and explicit expiration even before TTL cleanup. Site mutations require the canonical origin and authenticated owner. CORS is an additional browser control.
- Use raw-body HMAC validation, one durable payment-period record per captured invoice payment, and idempotent event handling. A callback signature or mandate authorization alone cannot create coverage.
- Keep signing, email, database and payment secrets exclusively server-side. Never log account tokens, callback URLs or full provider payloads. Suppress upstream error payloads in user responses.
- Client-side license checks are a deterrent. A user who controls the local browser can modify it. Multiple verified email identities can obtain separate account trials. The product uses no fingerprinting.
- Compromise of the browser profile can expose local data. Exported files are ordinary downloadable files. The service offers no cloud backup or end-to-end encryption claim.

## Upstream references

[Chrome New Tab overrides](https://developer.chrome.com/docs/extensions/develop/ui/override-chrome-pages) · [Chrome identity](https://developer.chrome.com/docs/extensions/reference/api/identity) · [WXT entrypoints](https://wxt.dev/guide/essentials/entrypoints.html) · [Dexie versions](https://dexie.org/docs/Dexie/Dexie.version()) · [Auth.js v4 email](https://next-auth.js.org/providers/email) · [Resend email API](https://resend.com/docs/api-reference/emails/send-email) · [Razorpay subscription verification](https://razorpay.com/docs/payments/subscriptions/integration-guide/) · [Razorpay webhook validation](https://razorpay.com/docs/webhooks/validate-test/) · [Vercel monorepos](https://vercel.com/docs/monorepos).

