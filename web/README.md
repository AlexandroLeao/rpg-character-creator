# Adventure Files — Frontend

The `web/` directory contains the React/TypeScript/Vite single-page application for Adventure Files. It presents a bilingual pixel-art character creator and authenticates users with **Supabase Auth**. Protected character operations use the Express API in [`api/`](../api/README.md); they do not write directly through a privileged browser client.

## Implemented Experience

- Retro START screen, responsive artwork, reduced-motion-aware transitions and PT/EN UI.
- Email/password signup, confirmation, login, link-based recovery and per-tab session restoration.
- Google sign-in in the reviewed public profile, with versioned terms acknowledgement and server-mediated session admission.
- Cloudflare Turnstile for configured authentication flows.
- Six-stage creator with eight classes, explicit Final Review and saved draft handling.
- One saved character per account; edit, delete and browser-export actions.
- PNG **Story/Status (1080 × 1920)** and **Portrait (1080 × 1350)** exports from the saved character.
- Extras/credits panel and password-reconfirmed self-service account deletion through the API.

PDF export, direct social publishing, gameplay and multiplayer are outside the implemented MVP.

## Local Setup

**Requirements:** Node.js 24, npm, a configured Supabase project and the Express API on port 3000.

From `web/`:

```bash
npm ci
cp .env.example .env.local
```

After configuring the ignored environment file below, run `npm run dev`.

Set only **public browser configuration** in `.env.local`:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_PUBLIC_KEY
VITE_TURNSTILE_SITE_KEY=YOUR_PUBLIC_TURNSTILE_SITE_KEY
```

The Turnstile site key must match an allowed hostname when CAPTCHA enforcement is enabled. Never place `SUPABASE_SECRET_KEY`, Supabase service-role keys, database passwords or SMTP credentials in `VITE_*` variables: Vite makes them visible to browser users.

The default local profile does not enable the public Google broker. See the [OAuth profile reference](../docs/oauth-broker.md) before configuring a separate reviewed environment.

Start the API separately using the [API guide](../api/README.md). Vite forwards development `/api` requests to `127.0.0.1:3000`; this proxy is **not** part of a production build.

For a Codespaces forwarded port, from `web/` run:

```bash
npm run dev -- --host 0.0.0.0 --port 5174
```

Open the forwarded port in the Codespaces Ports panel. Configure its exact origin in the API's `CORS_ORIGIN` when necessary.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite |
| `npm test` | Run Vitest/React Testing Library |
| `npm run lint` | Run ESLint |
| `npm run build` | Type-check and build |
| `npm run preview` | Serve the built frontend locally; does not start the API |

Frontend code and tests live under `src/`; static artwork, fonts and favicon live under `public/`. Session behavior is documented in [Session and Password Recovery](../docs/auth-session-recovery.md). The ordinary signup checkbox alone does not establish server-side legal-consent history. The AF-10 Google flow has separately recorded versioned acceptance and session admission; see the [OAuth broker reference](../docs/oauth-broker.md).

## Deployment and Verification

The [Vercel configuration](vercel.json) rewrites `/api/*` to the currently configured **staging-named** Render API and other app routes to `index.html`. Its `/reset-password` response includes a `noindex` header. The canonical and sharing metadata refer to the existing stable `adventure-files-staging.vercel.app` origin.

This is one accepted free-tier demo topology, **not independently isolated staging and production services**. Confirm Vercel deployment revision, Supabase Auth redirects, Turnstile server-side enforcement and actual API routing after environment changes; a successful build alone does not establish live authentication readiness.

**Historical evidence (2026-11-12):** [Frontend CI](https://github.com/AlexandroLeao/rpg-character-creator/actions/runs/43227874332) passed **183 tests across 20 files**, lint and build. A separate [full-stack Playwright run](https://github.com/AlexandroLeao/rpg-character-creator/actions/runs/43235672788) passed **three Chromium scenarios** on an isolated local stack. These results are dated and are not current production-site verification.

See [System Requirements](../docs/requirements.md), [Product Experience](../docs/product-experience.md), [Engineering Evidence](../docs/post-mvp-engineering.md) and the [Documentation Index](../docs/README.md).
