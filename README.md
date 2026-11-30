# Bookmark Workspace

A Chrome New Tab extension with a local bookmark library, a Next.js account portal, and a MongoDB licensing and Razorpay billing service. Trial access requires verified email and lasts up to 72 elapsed hours from installation. The sole commercial plan is an explicitly authorized US$1 monthly subscription.

## Open the review build

The review kit includes the source tree and a portable Git history with the checked-in pnpm lockfile. To start a standalone repository from that history, run `git clone source-history.bundle bookmark-workspace` after extracting the kit.

1. Extract the source kit. Open `chrome://extensions` in desktop Chrome and turn on Developer mode.
2. Choose **Load unpacked** and select `release/chrome-mv3`, the directory containing `manifest.json`. The same extension is also in `release/bookmark-workspace-0.1.0.zip`. Extract that ZIP before using Load unpacked.
3. Open a normal new tab. The supplied package has no production domain or license verification keys. It opens in recovery mode and includes local review instructions. No account, charge or public deployment is created by installing it.
4. To exercise editing without external credentials, use the isolated development review below. To exercise actual verified-email activation, configure the site and API.

## Run an interactive development review

Use Node.js 24 LTS and pnpm 10.14.0. Commands run from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm review
```

The review command starts a separate browser profile, builds with a fresh development verification key, imports 100 synthetic bookmarks through the UI, and issues a one-hour signed test trial. Close that window to end the review. It uses no real account or payment. The installable release has no command or UI to issue a license. On Windows, a recent installed Chrome can be selected in PowerShell with `$env:CHROME_EXECUTABLE = 'C:\Program Files\Google\Chrome\Application\chrome.exe'`.

## Run the account service

1. Provision a test MongoDB replica set or use a dedicated Atlas development database. Transactions require a replica set. Choose a non-production database and a least-privilege credential.
2. Copy `.env.example` to `apps/web/.env.local`. Fill in the test database and service settings locally. Never commit that file.
3. Run `pnpm keys:dev` from the root. Append the generated settings from `.private/license.env` to the local environment file, replacing blank settings. Keep its private JWK and the session secret private. The command refuses to overwrite an existing key.
4. Configure a verified sender and test recipient for Resend. In the Razorpay test dashboard, create a USD monthly plan for exactly 100 minor units and set its ID, API credentials and webhook secret.
5. Run `pnpm setup:auth` on a networked machine. This installs the pinned Auth.js v4 email runtime and its matching MongoDB adapter under `apps/web/auth-runtime`. Retain and review its generated npm lockfile before release. The root pnpm lockfile covers the locally exercised build and test dependencies.
6. Run `pnpm db:indexes` and `pnpm dev:web`. Open http://localhost:3000. The health endpoint is `/api/health`. Use `/api/auth/signin` to verify email.
7. Set `WORKSPACE_PUBLIC_CONFIG` to the **absolute** path to `.private/public.json` and run `pnpm dev:extension`. Load `release/chrome-dev` unpacked. Copy its ID from Chrome into `ALLOWED_EXTENSION_IDS`, restart the web server, and choose **Activate workspace**. After verifying email, return to the original linking window and choose **Continue linking**.
8. In Settings, choose **Verify now** after checkout or cancellation. The server verifies the provider’s payment records. See [the deployment and billing guide](docs/OPERATIONS.md) before configuring provider callbacks.

The checked-in review ZIP deliberately has an unconfigured origin. Build a new package after setting public configuration. Secrets belong only on the server.

## Commands

| Command | Result |
| --- | --- |
| `pnpm dev` | Run the web dev server and the review-extension watcher together |
| `pnpm dev:web` / `pnpm dev:extension` | Run one application |
| `pnpm keys:dev` | Generate a fresh local ES256 keypair and web session secret |
| `pnpm test` | Unit and React component tests |
| `pnpm test:integration` | Start an isolated local MongoDB replica set and test account and payment transitions with a simulated payment provider |
| `pnpm test:e2e` | Run Playwright against an unpacked extension in fresh profiles |
| `pnpm benchmark` | Import 10,000 synthetic bookmarks and record cold, warm and search measurements |
| `pnpm fixture 1000` | Write a synthetic JSON backup under `.private`. Supported counts are 100, 1,000 and 10,000 |
| `pnpm build` | Build the review extension and optimized Next.js site |
| `pnpm lint` | Inspect the generated manifest and packaged scripts. Run `pnpm build:extension` first |
| `pnpm typecheck` | Check the locally buildable TypeScript projects |
| `pnpm package:extension` | Build the review ZIP, unpacked folder and SHA-256 metadata |
| `pnpm setup:framework` | Install the pinned WXT, Dexie, MiniSearch and dnd-kit release toolchain on a connected machine |
| `pnpm package:release` | Build and inspect a WXT release candidate using the configured public origin and keys |
| `pnpm metrics [from-ISO] [to-ISO]` | Print founder metrics from the configured commercial database |

The MongoDB integration suite needs `mongod` on PATH or `MONGOD_EXECUTABLE` set to that executable’s absolute path. It creates a temporary data directory and chooses an unused loopback port. Browser runs use Playwright Chromium by default or `CHROME_EXECUTABLE` above.

## What is in the project

- `apps/extension/src` holds the React dashboard, popup, settings, native bookmark reader, worker, local data services, import/export and licensing.
- `apps/extension/framework` holds the release WXT entrypoints and library adapters. The locally verified esbuild package uses the same UI, data rules and account service with native IndexedDB, a local worker search index, and HTML drag-and-drop.
- `apps/web` contains the public site, checkout, account and linking pages and Node.js API.
- `packages` contains shared product rules, typed contracts and design tokens.
- `scripts` contains packaging, development keys, benchmarks, indexes, metrics and the deletion workflow.
- [Build status and release gates](docs/BUILD_STATUS.md), [architecture and trust boundaries](docs/ARCHITECTURE.md), [API contracts](docs/API.md), [permissions](docs/permissions.md), [operations and recovery](docs/OPERATIONS.md), [manual acceptance](docs/ACCEPTANCE.md), [business assumptions](docs/BUSINESS.md) and [store submission materials](docs/STORE.md) accompany the source.

## Troubleshooting

**New Tab opens elsewhere.** Test a regular new tab. Check Chrome startup and extension settings. Session restore, custom startup URLs, Incognito and other New Tab extensions can change which page appears.

**Activation cannot connect.** Check that this is a configured build, its exact origin matches the site, MongoDB indexes exist, email delivery works and the extension ID is allowlisted. The review ZIP intentionally has no real account endpoint.

**A save reports a concurrent edit or quota error.** Keep the draft open, export a backup and review the latest record in another tab. Reopen the editor to apply your changes to the current revision. A failed write is rolled back.

**An install or update fails.** Keep the browser profile and export before attempting repair. Uninstalling can erase all workspace-only data. See the recovery runbook before removing anything.

