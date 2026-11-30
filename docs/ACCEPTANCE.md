# Release acceptance

Use disposable browser profiles, synthetic bookmarks and provider test mode. Record version, configuration and date. Use the results in BUILD_STATUS.md to distinguish automated evidence from remaining release work.

| Flow | Manual steps and expected observation |
| --- | --- |
| Fresh install and startup | Load unpacked, open a regular new tab, then restart Chrome with New Tab, restored session and custom startup settings. Confirm the extension only controls New Tab. Check Incognito and another New Tab extension |
| Verified email and linking | Register online, request email, open the link, return to the original flow and continue. Check profile ID, callback state, verified trial deadline and no payment required. Repeat with expired code, cancelled flow, offline install and a second profile |
| Native permission lifecycle | Start with access denied. Try Chrome bookmarks, deny the prompt, retry and grant it. Create and rename a nested folder in Chrome’s manager, move a native bookmark and verify the live view. Import a copy, revoke optional permission in Chrome, then verify native results disappear and the copy survives |
| Capture | Open a normal HTTPS page, save from the popup with note/tags and destination. Test context menu for a link and a page, then configure a free shortcut at chrome://extensions/shortcuts. Try a duplicate and an unsupported page. Preview open tabs, deselect tabs, save and compare exact counts |
| Local consistency | Open two dashboard tabs, edit the same bookmark in both, save one then save the stale draft. The stale draft must remain available and receive a conflict. Restart the browser and inspect the data |
| Import and recovery | Import selected Chrome folders, Netscape HTML and valid JSON. Inspect dry-run counts. Test malformed JSON, an unsupported URL, duplicate links, oversized files, cancellation and low storage. Replace requires confirmation and a snapshot. Reimport that snapshot. Export in recovery mode |
| Organization and accessibility | Create spaces and boards, drag a bookmark, use Move and keyboard alternatives. Favorite, tag, bulk move/trash, Undo and restore. Use grid/list, compact mode, light/dark/system themes, keyboard shortcuts and a small viewport. Confirm visible focus, dialog Escape, labels and announcements |
| Batch opening | Preview a board. More than ten tabs requires explicit count confirmation. Unsupported URLs must never launch. Retry after trial expiry and confirm no tabs were opened |
| Offline and revocation | With a valid trial, go offline and verify edits until the original deadline. Paid verification lasts at most seven days and is capped by paid-through. Roll the clock backward on a disposable test environment. Revocation should apply on reconnect. Export remains available |
| Payments | Use a controlled verified account and Razorpay test credentials. Try a declined mandate, abandoned checkout, duplicate clicks, authorization-only, captured first charge, renewal, failure, cancellation, refund and dispute. Delay and redeliver webhooks. Compare account state and signed license to the merchant ledger |
| Security and data flow | Inspect manifest permissions, authorization headers, cache headers, raw signature handling and public build contents. During ordinary local save/search/export, confirm zero outgoing bookmark content. Opt-in events must contain only allowlisted event names |
| Release build | Install the WXT artifact from package:release in a new profile. Repeat core browser flows, check injected keys, issuer, exact API host, CSP and extension ID. Compare screenshots to the exact submitted build. Check Auth.js email flow on an authorized preview deployment |
| Deletion and rollback | Test deletion with active and pending billing. Confirm charging has stopped before erasure. Rehearse restore to a separate DB and rollback with the previous extension contract. Check local reset, sign-out and cross-account isolation separately |

Automated scripts use a dedicated development signing key and isolate browser and database profiles. No UI control in the production build grants entitlement.

