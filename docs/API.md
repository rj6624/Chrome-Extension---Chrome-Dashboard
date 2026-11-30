# API v1

All application routes use the Node.js runtime. JSON errors contain a stable code, a safe message and a request ID. Throttled responses include Retry-After. General request bodies are capped at 16 KiB and the raw webhook at 256 KiB. Auth and licensing responses use no-store caching. Browser cookie mutations require an exact website Origin. Extension requests use random proofs or bearer credentials.

| Method and path | Authorization and result |
| --- | --- |
| POST /api/v1/installations/register | Random installation ID, observed time, and proof. Record original deadline, return a 15-minute bootstrap proof, provisional signed token and server time |
| GET or POST /api/auth/* | Auth.js passwordless email, verification and web session endpoints |
| GET /link | Interactive linking page. Validate email and explicitly continue |
| POST /api/v1/extension/authorize | Verified web cookie. Exact allowlisted redirect, installation, state and S256 challenge. Return a redirect with a three-minute single-use code |
| POST /api/v1/extension/token | Redeem code atomically with verifier, installation proof and redirect. Bind the earliest trial and return rotating credentials and signed entitlement |
| POST /api/v1/extension/refresh | Valid hashed refresh credential and installation ID. Rotate and return the current entitlement |
| POST /api/v1/extension/logout | Invalidate the matching refresh session |
| POST /api/v1/trial/activate or /api/v1/license/verify | Scoped access bearer. Read current claims for the already linked profile. The one-time trial binding is part of token exchange |
| POST /api/v1/usage | Scoped access bearer. Only the four allowlisted coarse events are accepted. Extension opt-in is off by default |
| GET /api/v1/account or /api/v1/billing/status | Verified website session. Return own provider state, paid-through, trial end, cancellation, deletion and available receipt |
| GET /api/v1/devices | List own linked, unexpired profile sessions |
| DELETE /api/v1/devices/{installationId} | Revoke only an owned profile |
| POST /api/v1/billing/checkout | Verified owner. Validate the remote plan, reserve a creation operation, then create or resume checkout |
| POST /api/v1/billing/verify | Verify subscription callback HMAC against the owned server-side subscription ID. Reconcile captured payment and paid invoice |
| POST /api/v1/billing/reconcile | Bounded owner-scoped recovery for missed or delayed events |
| POST /api/v1/billing/cancel | Cancel at cycle end or close a pending subscription as appropriate |
| POST /api/v1/account/deletion-request | Fence future checkout, cancel charging, revoke extension sessions and queue operator review |
| POST /api/webhooks/razorpay | Validate raw bytes and X-Razorpay-Signature, persist event ID and processing status, await reconciliation before success |
| GET /api/health | Minimal process health and API version. Database, email and payment readiness are tested separately |

The issuer signs claims for subject, profile ID, kind, token version, issued-at, not-before, expiration and commercial boundary. Never send a private signing JWK to the extension. Only add optional fields to v1 once released. Keep the preceding public key and API contract available through Web Store update lag.

