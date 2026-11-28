# Adventure Files

**Adventure Files** is a bilingual, retro-styled full-stack web application for creating, saving, editing and exporting fictional RPG characters. It is a **character creator, not a playable game**.

The application combines a React/TypeScript interface, an Express API, Supabase authentication and PostgreSQL storage with Row Level Security (RLS).

**Demo:** [adventure-files-staging.vercel.app](https://adventure-files-staging.vercel.app/)  
**Documentation:** [Engineering documentation index](docs/README.md)  
**Project status:** Owner-accepted MVP (November 5, 2026); R1–R5 post-MVP engineering improvements merged by November 12, 2026. AF-10 Google OAuth published and owner-accepted on November 28, 2026. See the [AF-10 release record](docs/af10-oauth-release.md) for dated evidence and residual operational limits.

## Features

- Portuguese and English interfaces with a minimalist pixel-art identity and responsive layouts.
- Email/password accounts, email confirmation, password recovery, per-tab session behavior and account deletion.
- Google sign-in (OAuth 2.0 / OpenID Connect), with terms acknowledgement, server-side admission and protected session delivery. Google-only accounts can set a password through verified email recovery before account deletion.
- Cloudflare Turnstile integration for supported authentication flows when server-side CAPTCHA enforcement is configured.
- Eight character classes and a six-stage creator: **Identity → Origins → Equipment → Essence → Journey → Final Review**.
- One saved character per verified account, with owner-scoped create/update/read/delete operations.
- Browser-generated **PNG Story/Status (1080 × 1920)** and **PNG Portrait (1080 × 1350)** exports from saved character data.
- Accessible keyboard interactions, reduced-motion-aware transitions and an authenticated Extras/credits panel.
- Automated frontend, API, database-security, container-smoke and isolated full-stack browser checks.

The completed MVP excludes combat, multiplayer, multiple characters per account, PDF export and direct social publishing. The approved detailed requirements and catalogs remain in [System Requirements](docs/requirements.md) and [Customization Catalog](docs/customization-catalog.md).

## Architecture

| Layer | Implementation | Responsibility |
| --- | --- | --- |
| Frontend | React 19, TypeScript, Vite 8 | UI, local draft, Supabase browser auth and browser PNG exports |
| API | Node.js 24, Express 5, TypeScript | Authenticate Bearer tokens, validate character data and enforce account ownership |
| Identity and data | Supabase Auth, PostgreSQL, RLS | Sessions, persistent character records and owner-restricted database policies |
| API contract | OpenAPI 3.1 | Machine-readable HTTP operations and schemas |
| Hosting | Vercel frontend, Render API, Supabase | Existing free public demo topology; isolated AF-10 QA was used separately |
| Engineering quality | Vitest, Supertest, React Testing Library, pgTAP, Playwright, Docker, GitHub Actions | Separate checks for application, database and local integration behavior |

The React frontend communicates with Supabase Auth for account flows and calls the Express API for protected character operations. The API validates identity and uses user-scoped database access; privileged credentials must **never** be exposed to the browser.

The frontend [Vercel rewrite](web/vercel.json) routes `/api/*` to the configured Render service, currently named `adventure-files-api-staging`. The URL names do **not** establish separate production and staging environments; the original demo is the public deployment. AF-10 QA used separate infrastructure. More detail: [System Architecture](docs/architecture.md).

## Repository Structure

```text
.github/workflows/        Path-filtered frontend, API, database, E2E and Docker checks
api/                      Express API, OpenAPI contract, server tests and Dockerfile
docs/                     Requirements, architecture, UX, release history and engineering roadmap
e2e/                      Isolated local full-stack Playwright suite
supabase/                 SQL migrations, database security tests and local CLI config
web/                      React app, UI tests, static assets and Vercel configuration
README.md                 Project entry point
```

## Local Development

**Prerequisites:** Node.js 24, npm and Git; a configured Supabase project for normal development. Local Supabase security/E2E suites additionally require Docker and the Supabase CLI.

### 1. Configure the API

From the repository root:

```bash
cd api
npm ci
cp .env.example .env
```

Configure `api/.env` using the [API example](api/.env.example). These values belong **only to the server**:

```dotenv
PORT=3000
CORS_ORIGIN=http://localhost:5173
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_PUBLIC_KEY
# Required only for server-side account deletion; never expose to the frontend.
SUPABASE_SECRET_KEY=sb_secret_YOUR_SERVER_ONLY_KEY
```

Use actual credentials in your ignored local `.env` file, **never in commits or screenshots**. The admin key is not needed for ordinary character CRUD; without it, the account-deletion endpoint is unavailable by design.

Start the API from `api/`:

```bash
npm run dev
```

### 2. Configure the frontend

In another terminal, from the repository root:

```bash
cd web
npm ci
cp .env.example .env.local
```

Set frontend-visible values in `web/.env.local`:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_PUBLIC_KEY
VITE_TURNSTILE_SITE_KEY=YOUR_PUBLIC_TURNSTILE_SITE_KEY
```

The Turnstile site key is public configuration. Set it only for a hostname authorized in Cloudflare; when Supabase CAPTCHA enforcement is active, corresponding frontend support and approved origins are required. **Never put `SUPABASE_SECRET_KEY`, SMTP passwords or other privileged credentials in `VITE_*` variables.**

Start the frontend from `web/`:

```bash
npm run dev
```

Vite normally serves port **5173** and proxies `/api` to `http://127.0.0.1:3000` during development. In Codespaces, a separate forwarded port may be selected. See the [web guide](web/README.md) for that configuration.

### 3. Run applicable checks

```bash
npm test --prefix web
npm run lint --prefix web
npm run build --prefix web

npm test --prefix api
npm run lint --prefix api
npm run build --prefix api
```

Other validation is intentionally separate:

- [Supabase database tests](supabase/README.md) require an isolated local Supabase/PostgreSQL stack.
- [Full-stack Playwright](e2e/README.md) uses a disposable local Auth/database stack and real browser flows.
- [API Docker smoke](api/README.md) checks a local, non-root API container without hosted credentials.

Do **not** run database reset/push commands against a hosted project or a local database with valuable data solely to follow this README.

## HTTP API

| Method | Route | Authentication | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health response |
| `GET` | `/api/characters/me` | Bearer token | Read the current user's character |
| `PUT` | `/api/characters/me` | Bearer token | Create or update the current user's character |
| `DELETE` | `/api/characters/me` | Bearer token | Delete the current user's character |
| `DELETE` | `/api/account/me` | Bearer token plus fresh verification | Delete the current account and associated character |

For request schemas, status codes and authorization behavior, use the [OpenAPI 3.1 contract](api/openapi.json) and [API guide](api/README.md). Email/password signup/login/recovery are **Supabase Auth operations**. Google sign-in uses a separately mounted OAuth broker (`/api/oauth/begin`, `/api/oauth/callback`, `/api/oauth/take`, `/api/oauth/ack`); see the AF-10 release record.

## CI and Verification

The repository defines **five path-filtered GitHub Actions workflows**:

| Workflow | Triggered by changes to | Scope |
| --- | --- | --- |
| [Frontend](.github/workflows/frontend.yml) | `web/**` and its workflow | Vitest, ESLint and build |
| [API](.github/workflows/api.yml) | `api/**` and its workflow | Vitest/Supertest, ESLint and build |
| [Database](.github/workflows/database.yml) | `supabase/**` and its workflow | Local Supabase migrations and pgTAP |
| [Full-stack E2E](.github/workflows/full-stack-e2e.yml) | `web/**`, `api/**`, `supabase/**`, `e2e/**` and its workflow | Playwright Chromium against disposable local services |
| [API Docker](.github/workflows/api-docker.yml) | `api/**` and its workflow | Container build and credential-free HTTP smoke |

These run on matching Pull Requests and relevant pushes to `main`; a docs-only change outside those paths does not match their configured path filters. No combined workflow, public-site penetration test or full WCAG conformance certification is claimed.

**Dated verification baseline (November 12, 2026):** separate applicable CI runs recorded **183 frontend tests**, **133 API tests** (plus two opt-in integration tests skipped), **39 pgTAP assertions** and **3 Playwright scenarios**, along with a successful API Docker smoke. These results are **historical**, across different runs, and do not guarantee the current production state. Evidence and limitations: [Post-MVP Engineering](docs/post-mvp-engineering.md).

## Hosting and Security Boundaries

The accepted demo uses Vercel Hobby, Render Free and Supabase Free. Availability, email deliverability and recovery are **best effort**; the owner accepted the absence of automatic backups for this disposable demo. An encrypted manual pre-AF-10 backup was verified; a separate restore was not rehearsed. The live API's post-R2 `Cache-Control: no-store` behavior still needs a separately documented **direct Render/proxy verification**. A successful CI run or Vercel status is not proof of that live-header check.

Do not commit keys, access tokens, database exports or real user data. Avoid executing destructive checks against hosted accounts. Reassess rate limiting, CSP and operational controls only as a separately approved change justified by actual requirements. See the [historical release and risk record](docs/free-portfolio-release.md).

## Documentation and Project Scope

- [Documentation index](docs/README.md) — ownership and authoritative sources
- [Project Overview](docs/project-overview.md) and [System Requirements](docs/requirements.md)
- [Product Experience](docs/product-experience.md) and [Customization Catalog](docs/customization-catalog.md)
- [Architecture](docs/architecture.md) and [Data Model](docs/uml/data-model.md)
- [Authentication and Recovery](docs/auth-session-recovery.md)
- [Post-MVP Engineering](docs/post-mvp-engineering.md) and [Release Record](docs/free-portfolio-release.md)
- [API](api/README.md), [Frontend](web/README.md), [Database](supabase/README.md) and [E2E](e2e/README.md) guides

This documentation applies to **`AlexandroLeao/rpg-character-creator` exclusively**. Engineering work belonging to other repositories is not part of the Adventure Files roadmap.

## Credits and License

Created by **Alexandro Milhomes Leão**. Original pixel-art illustrations were refined with AI assistance; the interface takes inspiration from classic games and computer systems without claiming affiliation with the referenced franchises.

[GitHub](https://github.com/AlexandroLeao) · [Support](mailto:adventurefiles.suporte@gmail.com)

No repository-wide open-source license is declared here. Check the individual dependencies and assets before assuming permission to reuse any material.
