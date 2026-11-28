# Google OAuth broker reference

The standard Express [OpenAPI contract](../api/openapi.json) covers health, character CRUD and account deletion. The browser-mediated OAuth exchange is a separate, explicitly mounted interface. This reference describes the implementation at the [accepted release revision](https://github.com/AlexandroLeao/rpg-character-creator/commit/696d385c4f7a41e610abc7aa049a76dea23106d3); it is not a public third-party integration API.

## HTTP interface

All paths are relative to the approved frontend origin through its API proxy. POST requests require the exact approved Origin and same-origin fetch metadata when present, `Content-Type: application/json`, a bounded Content-Length (maximum 4096 bytes), and exactly the listed body keys. The callback is a browser navigation, not a JSON request. The transaction cookie is HttpOnly, Secure, SameSite=Lax and expires after ten minutes; the browser and tab are bound to the transaction. Never persist or log callback codes, cookies, CAPTCHA proofs or session tokens.

| Method and path | Request | Successful response |
| --- | --- | --- |
| POST `/api/oauth/begin` | `accepted` boolean, `version` (current terms version), `tab` opaque tab key, `captchaToken` | 200: `id`, `location`; sets transaction cookie |
| GET `/api/oauth/callback` | Transaction cookie and a single `code` query parameter | 303 to `/af10/complete`; missing required existing consent may clear the cookie and redirect to completion |
| POST `/api/oauth/take` | Transaction cookie, `id`, `tab` | 200: Supabase `access_token`, `refresh_token`, `delivery`, and `receipt` |
| POST `/api/oauth/ack` | Transaction cookie, `id`, `tab`, `delivery` | 200: `acknowledged: true`; clears cookie |

Opaque IDs, tab and delivery keys are 43-character base64url values. The receipt contains `userId`, `termsVersion`, `acceptedAt`, `consentRecorded` and `providerRevoked`. Google provider tokens are not returned in the session delivery. The broker verifies the identity and consent, admits the session and reconciles provider-token revocation before delivery.

Generic failures: 400 rejected request; 429 temporary capacity/budget limit with Retry-After (1 or 60 seconds); 503 new starts paused with Retry-After 60; 404 when disabled or not mounted. OAuth responses set no-store, no-referrer, nosniff and a restrictive endpoint CSP. Do not treat these endpoint headers as proof of frontend CSP or hosted proxy behavior.

Source: [HTTP boundary](../api/src/lib/oauthReleaseHttp.ts), [broker](../api/src/lib/oauthReleaseBroker.ts), [runtime](../api/src/lib/oauthReleaseRuntime.ts).

## Configuration profiles

The default development server (`npm run dev`, or compiled `dist/server.js`) does not mount the public broker. The separately reviewed hosted public profile uses `node dist/publicServer.js` after build and schema preparation. The public profile enforces fixed approved HTTPS origins; it is not a portable local OAuth setup.

| Setting | Purpose |
| --- | --- |
| `AF10_PUBLIC_RELEASE` | Explicit public server activation |
| `AF10_PUBLIC_TERMS_VERSION` | Approved version `af10-terms-v1` |
| `AF10_PUBLIC_ACCEPT_NEW_STARTS` | Controls new starts; false preserves completion and cleanup |
| `AF10_PUBLIC_WEB_ORIGIN`, `AF10_PUBLIC_BACKEND_ORIGIN`, `AF10_PUBLIC_SUPABASE_ORIGIN` | Reviewed origin bindings |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | Original environment identity, user-facing key and privileged server key |
| `AF10_OAUTH_CAPTCHA_SECRET`, `AF10_FLOW_ENCRYPTION_KEY`, `AF10_GOOGLE_CLIENT_ID` | Server CAPTCHA proof, flow encryption and Google client identity |
| `VITE_AF10_PUBLIC_RELEASE`, `VITE_AF10_PUBLIC_TERMS_VERSION`, `VITE_AF10_OAUTH_CAPTCHA_SITE_KEY` | Public browser profile and CAPTCHA site key |

Use the existing reviewed environment, never copy QA credentials to public services, and never expose server-only secrets in Vite variables. Consult [configuration validation](../api/src/lib/reviewServerConfig.ts), [profile constants](../api/src/lib/oauthReleaseProfile.ts), and the [release record](af10-oauth-release.md) for schema prerequisites, redirect configuration, operational risks and rollback. This reference was checked against source; no fresh live exchange or contract-test run is claimed. The machine-readable OAuth contract and regression tests remain a separate follow-up.
