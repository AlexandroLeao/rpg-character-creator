# Adventure Files

A bilingual, retro-styled full-stack web application for creating, managing and exporting fictional RPG characters. Adventure Files is a character creator, not a playable game.

[Live demo](https://adventure-files-staging.vercel.app/) · [Documentation](docs/README.md) · [API reference](api/openapi.json) · [Quality engineering](docs/quality-engineering.md)

## Features

- Portuguese and English interfaces, responsive pixel-art design and keyboard support.
- Email/password authentication, email confirmation, link-based password recovery and Google sign-in with consent and server-side session admission.
- Eight character classes and a six-stage creator: Identity, Origins, Equipment, Essence, Journey and Final Review.
- One saved character per verified account, with owner-scoped read, create, edit and delete operations.
- Browser-generated PNG exports: Story/Status (1080 × 1920) and Portrait (1080 × 1350).
- Verified self-service account deletion and Cloudflare Turnstile for configured authentication flows.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 8, CSS |
| Backend | Node.js 24, Express 5, TypeScript, REST, OpenAPI 3.1 |
| Identity and data | Supabase Auth, OAuth 2.0 / OpenID Connect, PostgreSQL, RLS |
| Automated checks | Vitest, React Testing Library, Supertest, pgTAP, Playwright, ESLint |
| Delivery | GitHub Actions, Docker, Vercel, Render, Supabase |

The React client uses Supabase Auth and calls Express for protected character operations. The API verifies identity and accesses PostgreSQL with user-scoped authorization; database RLS independently restricts ownership. The published Google flow uses a separate server-side broker. See [architecture](docs/architecture.md) and the [OAuth release record](docs/af10-oauth-release.md).

## Quality engineering

In addition to the application's standard checks, the project includes separately versioned QA and engineering laboratories: Jira/Kanban, Postman and Postman CLI, BDD/Cucumber/Gherkin, Playwright across Chromium, Firefox and WebKit, Cypress, advanced SQL, OWASP ZAP, and Java/Maven/Selenium/JUnit.

These are isolated deliveries with dated test evidence, not additional production dependencies. Newman was evaluated and is not the selected runner. All ten roadmap stages have recorded scoped acceptance. The [quality engineering index](docs/quality-engineering.md) identifies exact commits, results and limitations.

## Getting started

Prerequisites: Node.js 24, npm, Git and a configured disposable Supabase environment. For isolated database and browser checks, also install Docker and the Supabase CLI.

From the repository root:

```bash
npm ci --prefix api
npm ci --prefix web
cp api/.env.example api/.env
cp web/.env.example web/.env.local
```

Configure the ignored environment files using the [API setup](api/README.md) and [frontend setup](web/README.md). Use only a disposable development project; never expose server secrets in frontend variables or commit credentials.

Start the API and frontend in separate terminals:

```bash
npm run dev --prefix api
npm run dev --prefix web
```

Open http://localhost:5173. Vite proxies API requests to port 3000. The default local profile supports email/password; the public OAuth profile is separately configured and must not be enabled against production for local development. See [authentication and recovery](docs/auth-session-recovery.md).

## Testing

```bash
npm test --prefix web
npm run lint --prefix web
npm run build --prefix web
npm test --prefix api
npm run lint --prefix api
npm run build --prefix api
```

Additional checks: [database/pgTAP](supabase/README.md), [local full-stack Playwright](e2e/README.md), and [API Docker smoke](api/README.md#optional-docker-smoke). Use disposable data only. Five path-filtered GitHub Actions workflows cover frontend, API, database, browser and container checks; these do not automatically run the independent QA laboratories.

## Repository layout

```text
.github/workflows/   CI workflows
api/                Express API, contract and tests
docs/               Product and engineering documentation
e2e/                Local full-stack Playwright suite
qa/                 AF-10 release and review artifacts
supabase/           Database migrations and tests
web/                React application and tests
```

AF-02–AF-09 laboratory files remain in their original versioned branches; their canonical links are in the [quality engineering index](docs/quality-engineering.md).

## Deployment and limitations

The public demo uses Vercel Hobby, Render Free and Supabase Free. Service names containing “staging” do not establish separate production and staging environments. Availability, email delivery and recovery are best effort. The accepted November 28, 2026 OAuth release and deferred operational/security maintenance are documented in [release evidence](docs/af10-oauth-release.md) and [quality engineering](docs/quality-engineering.md). Historical tests are not a guarantee of current production security or uptime.

## Author and license

Created by **Alexandro Milhomes Leão**. Original pixel-art illustrations were refined with AI assistance; the project is independent of referenced game franchises.

[GitHub](https://github.com/AlexandroLeao) · [Support](mailto:adventurefiles.suporte@gmail.com)

No repository-wide open-source license is declared. Check individual dependency and asset licenses before reuse.
