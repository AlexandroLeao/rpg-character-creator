# Adventure Files — MVP Release and Accepted-Risk Record

**Record type:** Historical delivery and operational acceptance  
**MVP accepted:** November 5, 2026  
**Scope:** Adventure Files application and its zero-budget demonstration environment

This document preserves the original MVP release decisions and **dated evidence**. It is **not** a checklist of currently incomplete launch gates. Later engineering improvements are documented in [Post-MVP Engineering](post-mvp-engineering.md) and the [AF-10 release](af10-oauth-release.md), which supersedes OTP-only recovery and the original authentication scope.

## Released Product Scope

The accepted MVP includes:

- Bilingual desktop/mobile START and authentication experiences.
- Confirmed email/password accounts, OTP password recovery and optional deployment-configured Turnstile protection.
- One owned character per account and a six-stage guided editor.
- Versioned PostgreSQL schema, owner-scoped RLS and protected Express CRUD.
- Explicit save, edit/delete, server-side verified account deletion and Extras/credits.
- Browser-generated PNG **Story/Status (1080 × 1920)** and **Portrait (1080 × 1350)** exports.

The project does **not** promise playable mechanics, multiplayer, PDF generation, multiple simultaneous characters or direct social publishing.

The owner reported successful PT/EN desktop/mobile signup, login, recovery, character CRUD, PNG export, account deletion/re-registration and two-account isolation as part of the November 5 acceptance. The original decision is tracked in [Issue #24](https://github.com/AlexandroLeao/rpg-character-creator/issues/24); bounded security checks and limitations were tracked in [Issue #31](https://github.com/AlexandroLeao/rpg-character-creator/issues/31). These are **historical owner/manual observations**, not a new independent test.

## Hosting Decision

| Component | Recorded host | Accepted constraint |
| --- | --- | --- |
| Frontend | Vercel Hobby | Stable URL has a staging-style name; no independent release environment is implied |
| API | Render Free | Possible cold starts and variable availability |
| Auth/database | Supabase Free | No automatic backup assurance for the accepted disposable demo; owner accepted this recovery risk |
| Authentication email | Dedicated Gmail custom SMTP | Appropriate only for controlled low-volume use; rate limits and deliverability are not guaranteed |

The frontend rewrite in [`web/vercel.json`](../web/vercel.json) targets the staging-named Render service. Reusing one environment for a public demonstration was a conscious zero-new-cost decision, **not production/staging isolation or a service-level availability commitment**. Verify provider plans, domains and settings before making any **new** operational claim.

## Dated Release Verification

| Observation | Recorded evidence | Boundary |
| --- | --- | --- |
| November 3–4 — API and data | Developer-reported health/`401` proxy checks and hosted owner-isolation tests | Manual snapshots; not current deployment assurance |
| November 3–4 — hosted database | Read-only confirmation of two migration versions, RLS and four owner policies, plus a snapshot with 2 characters and 0 missing Motivation | Historical inspection of one environment; not a backup or recurring audit |
| November 4 — feature CI | Frontend/API/database workflows passed at the documented implementation stage | Older test totals superseded by later dated baselines |
| November 5 — owner acceptance | PT/EN, mobile, authentication, recovery, deletion/re-registration, isolation and exports accepted | Owner report rather than independent penetration testing |
| November 12 — post-MVP | R1–R5 completed with updated CI evidence | [Engineering record](post-mvp-engineering.md); no new hosted audit claimed |

### Security Review — November 5, 2026

The recorded checks included HTTPS/HSTS and browser-hardening headers, a recovery-page `noindex` check, a Vercel-proxied unauthorized character request with `no-store`, CORS origin behavior and a public-bundle search for exposed private keys. The site received a historical **SecurityHeaders.com grade A**, which is a limited scanner observation, not a certification.

A **manual ZAP Safe-mode passive review** recorded **0 High, 7 Medium, 3 Low and 4 Informational** alerts across mixed first- and third-party hosts. These counts are **not** distinct confirmed application vulnerabilities or proof of a complete penetration test. Some inspected findings arose from third-party challenge content, a public CSS resource or integrity-related observations. No automated ZAP Baseline or active exploit test is claimed.

**At the November 5 snapshot:** a frontend CSP was absent; a direct Render unauthorized character response lacked `Cache-Control: no-store`; and there was no general Express rate limiter. These observations are historical. [R2](post-mvp-engineering.md) subsequently added early `no-store` behavior and reduced sensitive API error logging **in code**, but its direct **hosted** response-header check remains pending. CSP and application-level limiting remain deferred, not automatically authorized changes.

### Historical Dependency Audit

A development-dependency npm audit performed on **November 4, 2026** reported transitive `minimatch` findings through the lint/tooling dependency tree. That observation is dated and does not establish the repository's current vulnerability status. Do not automatically run `npm audit fix --force`, change major dependency versions or claim the issue resolved without an approved, tested compatibility review.

## Accepted Risks and Reverification Triggers

- **Backups/recovery:** no automatic backup guarantee was accepted for the disposable demo. Do not perform a hosted reset or migration under the assumption that it can be recovered.
- **Email:** Gmail SMTP is best effort. Recheck sender quotas, account confirmation, recovery, token handling and abuse protection before broad public usage.
- **Availability:** Render and Supabase free-tier inactivity behavior can affect response latency and availability.
- **Security controls:** verify current CAPTCHA enforcement, redirects, origin-specific CORS and response headers after relevant deployment/configuration changes.
- **Privacy:** do not expose private character records, JWTs, OTPs, SMTP passwords or admin credentials in issues, screenshots, tests or documentation.

These constraints were accepted for the original limited demonstration. A different deployment, meaningful real-user data, an incident or higher reliability requirements may justify a **new scope review**. They are not automatically new MVP release blockers.

## Evidence and Further Documentation

- [Historical release decision — Issue #24](https://github.com/AlexandroLeao/rpg-character-creator/issues/24)
- [Historical security follow-up — Issue #31](https://github.com/AlexandroLeao/rpg-character-creator/issues/31)
- [Post-MVP Engineering and dated CI runs](post-mvp-engineering.md)
- [Architecture](architecture.md) · [System Requirements](requirements.md) · [Data Model](uml/data-model.md)
- [Root README](../README.md) · [Documentation Index](README.md)

No application, configuration, database or hosting changes are authorized by this documentation record.
