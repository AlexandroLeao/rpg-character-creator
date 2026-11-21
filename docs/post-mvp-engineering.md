# Adventure Files — Post-MVP Engineering Record

**Repository:** `AlexandroLeao/rpg-character-creator`  
**Scope:** R1–R6 engineering work in Adventure Files only  
**Evidence baseline:** November 12, 2026; repository `main` includes R1–R5 through merge `348bc83` and the documentation closeout in `3fe824b`.

The RPG character creator MVP was accepted by the owner on **November 5, 2026** ([release Issue #24](https://github.com/AlexandroLeao/rpg-character-creator/issues/24)). The later engineering cycle improved verification, API contracts and local reproducibility without adding gameplay, changing the approved design or introducing paid services.

This file **does not plan or report engineering changes to other repositories**. References to presenting this application elsewhere are outside this project's delivery scope.

## Current Scope and Status

| Workstream | Outcome | Delivery evidence |
| --- | --- | --- |
| R1 — Technical baseline | Reconciled implementation, CI evidence, deployment limits and accepted risks | [PR #42](https://github.com/AlexandroLeao/rpg-character-creator/pull/42) — merged `8c36830` |
| R2 — Private API response and logging hygiene | Added early `no-store` on protected namespaces and fixed, non-sensitive error event identifiers | [PR #44](https://github.com/AlexandroLeao/rpg-character-creator/pull/44) — merged `f6f3102` |
| R3 — OpenAPI 3.1 contract | Documented the five implemented Express operations and bounded contract regression checks | [PR #46](https://github.com/AlexandroLeao/rpg-character-creator/pull/46) — merged `ea429e2` |
| R4 — Local API container | Added Node 24 multi-stage Docker image, non-root runtime and credential-free smoke workflow | [PR #48](https://github.com/AlexandroLeao/rpg-character-creator/pull/48) — merged `1c641b1` |
| R5 — Full-stack browser checks | Added isolated Playwright Chromium tests with real local Auth, Express, PostgreSQL and disposable users | [PR #50](https://github.com/AlexandroLeao/rpg-character-creator/pull/50) — merged `348bc83` |
| Documentation closeout | Reconciled R1–R5 evidence and risks | [PR #52](https://github.com/AlexandroLeao/rpg-character-creator/pull/52) — merged `3fe824b` |
| R6 — Further operational maturity | **Deferred / not implemented**; reassess only if concrete operational risk or real usage warrants it | No implementation or new runtime guarantee |

The workstreams above apply only to the RPG repository. They do **not** imply new hosting providers, automatic database backups, deployed Docker containers, client-side CSP or production-grade observability.

## Dated CI Evidence (2026-11-12)

| Verification | Recorded result | Source |
| --- | --- | --- |
| Frontend | **183 passed / 20 files**, ESLint and build passed | [Frontend main run](https://github.com/AlexandroLeao/rpg-character-creator/actions/runs/43227874332) |
| API | **133 passed / 10 files**, plus 2 opt-in local integrations skipped in a separate file; ESLint and build passed | [API main run](https://github.com/AlexandroLeao/rpg-character-creator/actions/runs/43233078424) |
| Database | **39 pgTAP assertions / 2 SQL files** passed | [Database main run](https://github.com/AlexandroLeao/rpg-character-creator/actions/runs/43233078236) |
| API Docker | Built actual API image; non-root process, health, unauthorized `401` and `no-store` smoke passed | [Docker main run](https://github.com/AlexandroLeao/rpg-character-creator/actions/runs/43233078118) |
| Full-stack E2E | **3 Chromium scenarios** passed against a disposable local Supabase stack | [E2E main run](https://github.com/AlexandroLeao/rpg-character-creator/actions/runs/43235672788) |

The total of **358 passing tests/assertions** adds 183 + 133 + 39 + 3 **across separate runs**; it is not a single combined execution, a coverage percentage or a claim that all five workflows ran against one identical revision. The Docker smoke is a separate pass, not an additional test count.

The two opt-in API integration tests are excluded from ordinary API CI. Neither the local Docker smoke nor the browser suite proves an authenticated **API-container-to-Supabase** integration or the current hosted environment's health.

## Operational Boundaries

The owner-accepted zero-budget demo uses **Vercel Hobby**, **Render Free** and **Supabase Free**. The services carry staging-style names but are a single accepted demo topology; do not claim independent production/staging isolation. Availability, cold starts, email throughput and recovery are subject to provider limits.

The absence of automatic database backups under the accepted free plan was acknowledged for a disposable demonstration environment. No documentation update authorizes a schema migration, hosted data reset, new paid dependency or backup-policy change.

### R2 Live Header Verification — Still Outstanding

R2 code and CI checks are complete, but the existing record does **not** independently verify the **post-R2 deployed** response headers. A later authorized, credential-free check should compare:

| Request | Expected behavior |
| --- | --- |
| `GET /api/health` directly on the configured Render API | `200` |
| `GET /api/characters/me` without a token, directly on Render | `401` and `Cache-Control: no-store` |
| The same requests through the configured Vercel `/api` proxy | Public health and unauthorized private behavior as above |

Confirm which deployed revision is live before recording success. Do **not** send account credentials or private data for this smoke. Older historical November 5 header observations were obtained **before** R2 and should not be mistaken for new verification.

### R6 — Deferred Candidates, Not Approved Work

- Consider CSP Report-Only only with tested compatibility for Vercel, Supabase and Turnstile.
- Consider a narrowly targeted rate limiter only if there is an identified abuse or availability issue and legitimate users behind proxies are not penalized.
- Consider privacy-safe observability and operational alerts only when use and maintenance requirements justify them.

These are risk-assessment candidates, **not** current functional requirements, shipped capabilities or authorization to modify production settings.

## Quality and Security Caveats

- Local/browser CI does not replace live hosted verification or a penetration test.
- A past manual ZAP Safe-mode passive review and security-header check are preserved in the [Release and Risk Record](free-portfolio-release.md); no later independent assessment is claimed.
- Supabase SQL migration and RLS controls remain versioned; different hosted environments must be checked separately before any change.
- The app still deliberately excludes gameplay, multiplayer, multiple characters per account and PDF exports.

## References

- [Root README](../README.md) · [Documentation Index](README.md)
- [API contract](../api/openapi.json) · [API guide](../api/README.md)
- [Database security](../supabase/README.md) · [E2E guide](../e2e/README.md)
- [Historical MVP acceptance and accepted risk](free-portfolio-release.md)
- [Source workflows](../.github/workflows/)

Future Adventure Files changes require their own scoped review. Work on professional profiles or other software projects is **not part of this roadmap**.
