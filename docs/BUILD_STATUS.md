# Bookmark Workspace 0.1.0 review status

**29 November 2026.** The local dashboard and website are ready for developer review. Commercial launch remains gated on a connected release build, verified-email delivery, a real Razorpay test-mode lifecycle, and founder configuration. No public deployment, store submission or charge took place.

## Review the deliverable

| Deliverable | Location and status |
| --- | --- |
| Installable review extension | `release/bookmark-workspace-0.1.0.zip` and `release/chrome-mv3/`. Loaded unpacked into desktop Chrome. The package has an intentionally unconfigured API origin and no signing keys. It provides onboarding and recovery. |
| Interactive editing review | Run `pnpm review` from an installed checkout. It opens a disposable browser profile containing 100 synthetic bookmarks and a one-hour development license. The fixture uses a separate key and stays outside the review ZIP. |
| Source and lockfile | React/TypeScript extension, Next.js App Router site and Node.js API, shared contracts and business rules, MongoDB setup, tests and founder scripts. The downloadable kit includes a standalone Git history containing the root pnpm lockfile. The original project folder sits inside an unrelated ancestor working tree. |
| Account service | Installation registration, code/PKCE exchange, profile allocation, rotating sessions, signed access, scheduled verification and revocation implemented. MongoDB-backed transitions exercised against a disposable replica set. |
| Billing and portal | Razorpay adapter, provider plan validation, checkout reservation, proof verification, raw webhooks, reconciliation, period-end cancellation, payment holds, receipt lookup, device management and deletion request implemented. Provider responses simulated in integration tests. |
| Release materials | Runbooks, original icons, Chrome screenshots, permission explanations, policy drafts, metrics, costs, CI and manual release checklist included. ZIP digest and public configuration recorded in `release/build.json`. |

## Recorded local checks

| Check | Result |
| --- | --- |
| Unit and React component tests | **26 passed.** Trial and offline boundaries, signature and installation binding, URL/import rules, search, mutation gates, payment evidence, HMAC verification and draft preservation after failed persistence. |
| MongoDB integration tests | **8 passed.** A real MongoDB 8.2 replica set exercised one-use codes and PKCE, refresh rotation, profile limits, durable rate limiting, cross-account isolation, coarse analytics, duplicate checkout and simulated provider event ordering, failure and retry. |
| Unpacked Chrome browser tests | **7 passed** in Chrome 158.0.8127.37. Covered New Tab, persistence after process restart, concurrent edits, expiry, recovery export, undo, import/replace, snapshot recovery, previous-schema migration, search, keyboard access, viewport width, popup draft recovery and board-launch confirmation. |
| Native Chrome bookmarks | The browser suite created and renamed a synthetic bookmark in a disposable profile, imported a folder and trashed the copy. Chrome retained the original. This test used a pre-granted fixture to exercise the real bookmark API. Optional grant, denial and revocation prompts remain manual. |
| Network observation | The browser test observed zero HTTP(S) requests from the dashboard during the tested local import/search/view sequence. Consent was off. Broader release traffic inspection remains in the manual checklist. |
| Build and type checking | Root review extension and optimized Next.js site built, and both main TypeScript projects passed type checking. The website passed seven local HTTP checks, including pricing, checkout, privacy, robots and health. |
| Packaged manifest and assets | Passed the manifest and bundle inspection. A separate Chrome smoke run opened the unconfigured ZIP's unpacked counterpart through a real New Tab override. The review-kit packager matches the inner ZIP byte for byte to the unpacked build and verifies the outer archive after writing. |

### Performance with 10,000 bookmarks

Measured using headless Chrome 158 on Windows, an Intel Core i7-1260P and 16 GiB of RAM. Cold runs restarted the browser process while OS caches remained available. Dashboard timing ends at the first committed bookmark list. Search timing ends at the committed ranked result after indexing. These are local measurements. See `benchmark.json` for sample counts and methodology.

| Measurement | Median | p95 |
| --- | ---: | ---: |
| Cold dashboard, 5 runs | 322 ms | 379 ms |
| Warm dashboard, 15 reloads | 137 ms | 182 ms |
| Index ready from navigation, 5 runs | 398 ms | 436 ms |
| Search after indexing, 25 queries | 11 ms | 31 ms |

## Open launch gates

1. **Install and verify the requested release stack.** npm registry downloads were unavailable in the build environment. The verified review package uses esbuild, native IndexedDB, an in-process data service with worker-based search, and native drag-and-drop. The separate WXT release path uses the shared React UI and services with Dexie, MiniSearch and dnd-kit adapters. Its connected dependency installation, lockfile generation, WXT build, type/API compatibility and complete repeat browser run are **NOT RUN**. Use `pnpm setup:framework` and `pnpm package:release` with a real public config. Keep the nested lockfile and run the release checklist against those exact bytes.
2. **Verify hosted authentication.** The Auth.js v4 email runtime is pinned separately and could not be installed here. Its nested lockfile, real email sign-in, session cookie lifecycle, email provider delivery and complete Chrome identity callback against a deployed site are **NOT RUN**. Configure MongoDB, sender/domain and allowlisted extension ID. Run the controlled two-profile linking scenario in the acceptance checklist.
3. **Verify payments and closure.** The actual Razorpay test merchant lifecycle is **NOT RUN**. Confirm that the merchant can accept USD 1.00 monthly recurring charges, with the required payment methods, fee schedule, settlement and tax presentation. Verify a captured invoice, webhook redelivery, renewal failure, period-end cancellation, refund, dispute and actual billing closure before enabling account erasure or live checkout.
4. **Complete the founder's production fields.** Supply approved legal identity, support address, jurisdiction, refund and financial-retention policy, production domain, email configuration, public extension ID, signing keys, commercial Vercel plan, store listing and review arrangement. Replace policy placeholders before publication.
5. **Complete remaining release checks.** Store acceptance and public deployment are **NOT RUN**. Manually exercise toolbar activation and shortcut configuration, native permission prompts and revocation, service-worker suspension, real network failures and quota exhaustion, a prior-version upgrade with production keys, accessibility, and rollback on the final artifact. The fixtures verify specific behaviors and do not constitute accessibility certification or a security audit.

## Handoff references

The root README contains installation, review and build commands. `docs/ACCEPTANCE.md` gives reproducible manual checks. `docs/OPERATIONS.md` covers Vercel, Atlas, email, webhooks, recovery, account deletion, key rotation and incident response. `docs/API.md`, `docs/ARCHITECTURE.md` and `docs/permissions.md` document implementation boundaries. `docs/STORE.md` and `docs/BUSINESS.md` contain submission drafts and founder assumptions.
