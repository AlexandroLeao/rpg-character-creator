# Adventure Files — Express API

This directory contains the Node.js 24, Express 5 and TypeScript API for Adventure Files. It validates Supabase Auth Bearer tokens, enforces per-user character access and delegates persistent storage to PostgreSQL with Row Level Security (RLS).

**API contract:** [OpenAPI 3.1](openapi.json). **Architecture:** [System Architecture](../docs/architecture.md). The OpenAPI file documents the existing HTTP contract; the implementation remains the runtime source of truth. There is no Swagger UI. The standard server does not mount OAuth; the published Google broker is documented in [OAuth broker reference](../docs/oauth-broker.md).

## Requirements and Setup

- Node.js **24**, npm and a Supabase project with the versioned migrations/RLS policies applied.
- Optional: Docker for credential-free image smoke tests; Supabase CLI and Docker for isolated local integration tests.

From the repository root:

```bash
cd api
npm ci
cp .env.example .env
```

After configuring the ignored environment file below, run `npm run dev`.

Edit the ignored `api/.env` file:

```dotenv
PORT=3000
CORS_ORIGIN=http://localhost:5173
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_PUBLIC_KEY
# Server only; needed to enable verified self-service account deletion.
SUPABASE_SECRET_KEY=sb_secret_YOUR_SERVER_ONLY_KEY
```

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP listener port; defaults to 3000 |
| `CORS_ORIGIN` | Comma-separated allowed browser origins |
| `SUPABASE_URL` | Supabase Auth/data endpoint |
| `SUPABASE_PUBLISHABLE_KEY` | Public Supabase project key; ordinary character requests still use the caller's Bearer JWT |
| `SUPABASE_SECRET_KEY` | **Privileged server-only** key for account deletion, never used for ordinary character CRUD |

**Never commit real `.env` contents or place the secret key in a `VITE_*` variable, frontend bundle, Docker build argument or public log.** A missing privileged key causes account deletion to fail closed with an availability error; do not add it to browser configuration to bypass that behavior.

In Google Cloud Shell or Codespaces, allow the specific forwarded frontend origin in `CORS_ORIGIN`. CORS does **not** replace authorization.

## HTTP Routes

| Method | Route | Access | Successful response |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | `200` with service status |
| `GET` | `/api/characters/me` | Confirmed user's Bearer token | `200` character, or `404` if absent |
| `PUT` | `/api/characters/me` | Confirmed user's Bearer token | `201` created or `200` updated |
| `DELETE` | `/api/characters/me` | Confirmed user's Bearer token | `204` |
| `DELETE` | `/api/account/me` | Bearer token plus fresh password/identity verification | `204` |

### Authentication and Ownership

The [middleware](src/middleware/requireAuth.ts) validates each Bearer access token through Supabase Auth, rejects unconfirmed accounts, and derives the user identity from the authenticated token—not from a request-supplied user ID. Character database operations use a user-scoped Supabase client so RLS enforces row ownership.

Supabase Auth handles email/password signup, sign-in, confirmation and recovery **outside** this Express router. The explicit public entrypoint mounts the separate browser-mediated Google broker; see [OAuth broker reference](../docs/oauth-broker.md). This API does not store passwords or implement its own password-reset token system.

### Character Payload and Validation

The [validation module](src/lib/characterValidation.ts) requires a trimmed name of 2–32 characters and approved catalog identifiers for class, ancestry, background, weapon, artifact, personality, aura, companion and motivation. The first five creator stages gather these fields; the sixth reviews them before saving.

- Each account can have **one** character, enforced by the database uniqueness constraint and owner-scoped operations.
- Existing historical records may contain legacy slugs or nullable Motivation on **read**; **new writes** follow the current catalog.
- A concurrent duplicate insert may be retried as an update; request validation is always performed before persistence.
- `PUT` uses validated data and never accepts another account's ID as the ownership authority.
- The detailed request/response schemas, HTTP errors and examples are in [openapi.json](openapi.json).

Expected errors include `400` invalid character/request data, `401` missing/invalid authentication, `403` unconfirmed account or failed fresh identity verification, `404` missing character/route, `409` constrained conflicts and `503` unavailable backing service. Error responses must not disclose secrets or upstream connection details. Oversized malformed JSON is subject to the current Express error handler; do not assume a separately implemented `413` response.

### Account Deletion

`DELETE /api/account/me` accepts a JSON body with the **current password**, the exact confirmation value `DELETE`, and (when supplied) a fresh `captchaToken`. It uses the independently authenticated Bearer identity, re-verifies the matching account on the server and performs Supabase Admin deletion only with a server-side key. The database foreign key cascades the character removal.

Account deletion is irreversible for the affected account. Test only with disposable local accounts; do not post real passwords, JWTs, CAPTCHA tokens or server responses containing credentials. The API logs use fixed error identifiers rather than sensitive provider exceptions.

### Private Responses and Logging

The Express app applies `Cache-Control: no-store` to `/api/characters/*` and `/api/account/*` before parsing and authentication. The public health route is separate. Unexpected errors and account-deletion exceptions are logged through fixed, non-sensitive event identifiers. These protections are implemented locally; **direct Render/proxy header behavior after R2 still requires a separately verified live check**.

## Test and Build Commands

Run from `api/`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Watch-mode API server |
| `npm test` | Standard Vitest/Supertest tests, including bounded OpenAPI regression checks |
| `npm run lint` | ESLint |
| `npm run build` | TypeScript compilation to `dist/` |
| `npm start` | Start previously compiled `dist/server.js` (standard profile; public release uses `dist/publicServer.js`) |
| `npx vitest run src/openapi.test.ts` | Focused specification tests |

Two additional local Auth/Express integration tests are **opt-in**. With an isolated Supabase CLI stack running, from `api/`:

```bash
RUN_LOCAL_AUTH_INTEGRATION=1 npx vitest run src/integration/characters.local.test.ts
```

The suite restricts itself to local CLI services and disposable accounts. **Do not run it against hosted Supabase or export the CLI status/keys to documentation.** See [Database Testing](../supabase/README.md).

## Optional Docker Smoke

The multi-stage [Dockerfile](Dockerfile) builds compiled Express output with production dependencies and runs as a non-root Node user. From the **repository root**, with Docker available:

```bash
docker build -t adventure-files-api:local api
docker run --rm --name adventure-files-api-local \
  -p 127.0.0.1:3000:3000 adventure-files-api:local
```

With no hosted Supabase credentials, the public health route can still return `200` and a protected unauthenticated route should return `401` with `Cache-Control: no-store`. In a separate terminal:

```bash
curl -i http://127.0.0.1:3000/api/health
curl -i http://127.0.0.1:3000/api/characters/me
docker stop adventure-files-api-local
```

Or run the managed, credential-free smoke script:

```bash
bash api/scripts/smoke-container.sh
```

This validates the container locally/CI; it does **not** prove authenticated container connectivity to Supabase, deployed Render health, database readiness or public-site security. Do not run Docker cleanup commands that remove unrelated containers or volumes.

## CI and Dated Evidence

The path-filtered [API workflow](../.github/workflows/api.yml) runs Vitest, ESLint and TypeScript build; the separate [Docker workflow](../.github/workflows/api-docker.yml) builds and smoke-tests the container. Other suites are independent.

On **2026-11-12**, the [API CI run](https://github.com/AlexandroLeao/rpg-character-creator/actions/runs/43233078424) passed **133 standard tests across 10 files**, with **two optional integration tests skipped** in an additional file. The [Docker CI run](https://github.com/AlexandroLeao/rpg-character-creator/actions/runs/43233078118) passed local container health, non-root and unauthenticated private-response checks. Those are historical checks, not claims that the hosted API was retested now.

For the approved release conditions and known operational limitations, see [Release and Risk Record](../docs/free-portfolio-release.md), [Post-MVP Engineering](../docs/post-mvp-engineering.md), [Data Model](../docs/uml/data-model.md) and [Documentation Index](../docs/README.md).
