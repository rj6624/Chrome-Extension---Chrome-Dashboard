# Chrome permissions

| Manifest capability | User-facing reason | Implementation |
| --- | --- | --- |
| storage | Small trusted preferences, installation metadata, session and license cache | src/background.ts, src/license.ts, src/usage.ts |
| activeTab | Read title and URL after a user invokes the toolbar or quick-save shortcut | src/ui.tsx, src/background.ts |
| contextMenus | Explicitly save a page or link | src/background.ts |
| alarms | Best-effort verification with daily deduplication and retry backoff | src/background.ts |
| identity | Open the verified account-linking flow and enforce this extension’s callback | src/background.ts |
| favicon | Read locally cached website favicons via Chrome’s on-device `/_favicon/` endpoint without network requests | src/SiteMark.tsx |
| bookmarks, optional | Read the native tree and listen for changes after consent. Import independent copies | src/native.ts, src/ImportDialog.tsx |
| tabs, optional | Preview available tab titles and URLs for explicit checkbox selection | src/ui.tsx |
| One exact API host | Registration, device linking, license verification, optional consented milestone delivery | Public build configuration and src/background.ts |
| chrome_url_overrides.newtab | Show the dashboard on regular new tabs | Generated MV3 manifest |

The application requests no history, cookies, broad host, content script or remote favicon requests. Cached site favicons are read locally from Chrome via `/_favicon/` with bundled SVG and letter marks as local fallbacks. Chrome bookmark mutation APIs are absent from the app. Revoking optional access removes the derived native view and search entries. Imported app records remain local.

