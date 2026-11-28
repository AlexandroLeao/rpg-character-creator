# Adventure Files — Project Overview

## Purpose

**Adventure Files** is a bilingual, retro pixel-art web application for creating, managing and exporting fictional RPG characters. It is an independent character-creation experience, **not** a playable RPG.

The accepted product scope combines an expressive desktop/mobile interface with email/password and Google authentication, a server-validated character model and one persistent character per account.

**MVP acceptance:** Owner-reported and recorded on November 5, 2026 ([Issue #24](https://github.com/AlexandroLeao/rpg-character-creator/issues/24)). The subsequent R1–R5 engineering work was completed by November 12, 2026. Google sign-in was published and accepted on November 28, 2026; see the [release record](af10-oauth-release.md) and [quality engineering index](quality-engineering.md).

## Product Objectives

- Provide an approachable six-stage character creator with explicit review and save.
- Give the experience a distinctive, restrained 8-bit/retro-computer identity without sacrificing keyboard access, responsiveness or legibility.
- Store and retrieve each account's own character with server-side authentication and PostgreSQL RLS.
- Allow users to edit or remove their saved character and download two static PNG layouts.
- Keep Portuguese and English content consistent while storing stable, language-independent catalog identifiers.
- Maintain an understandable and low-cost full-stack architecture suitable for a personal technical demonstration.

The detailed approved appearance, animation timings, screen sequences and interaction decisions are documented in [Product Experience](product-experience.md); functional acceptance criteria are in [System Requirements](requirements.md). These documents remain authoritative for product requirements and must not be silently changed to simplify the overview.

## Supported Journey

1. **START screen:** retro artwork and a keyboard/touch-accessible start action.
2. **Transition:** a reduced-motion-aware iris animation reveals authentication.
3. **Authentication:** email/password signup and confirmation, login, link-based recovery, or Google sign-in with guarded consent and admission.
4. **Authenticated area:** show the existing character or the create action; offer session and Extras/credits controls.
5. **Creator:** proceed through the approved six stages with explicit selections.
6. **Final Review:** inspect the draft and save it intentionally.
7. **My Character:** view, edit, export or delete the saved record; account deletion remains a distinct, verified server-side action.

A failed save should preserve the editable draft and provide feedback. Character creation is separate from account creation.

## Character Creator

| Stage | Required selections |
| --- | --- |
| 01 — Identity | Character class and name |
| 02 — Origins | Ancestry and background |
| 03 — Equipment | Weapon and artifact |
| 04 — Essence | Personality and aura |
| 05 — Journey | Companion and motivation |
| 06 — Final Review | Review existing selections and explicitly save |

Eight original classes are supported: Warrior, Paladin, Mage, Rogue, Ranger, Druid, Cleric and Bard. Catalog identifiers remain independent of the PT/EN display labels. Only **Companion** permits the `none` choice; **Artifact** requires an approved selection.

For field-level rules, migration compatibility and catalog changes, see the [Customization Catalog](customization-catalog.md), [Requirements](requirements.md) and [Data Model](uml/data-model.md).

## Character Management and Exports

An authenticated, confirmed account may save **one** character. The Express API validates the user and each write; Supabase/PostgreSQL uniqueness and RLS enforce storage ownership independently.

| Export | Dimensions | Delivery |
| --- | --- | --- |
| PNG Story/Status | 1080 × 1920 | Browser download from the **saved** character |
| PNG Portrait | 1080 × 1350 | Browser download from the **saved** character |

Exports use public project artwork and selected character data; they must not include passwords, access tokens or unrelated account information. Generating an export does not create another database record.

## Technology and Deployment

| Area | Current implementation |
| --- | --- |
| Frontend | React, TypeScript, Vite and CSS |
| Backend | Node.js/Express and TypeScript REST API |
| Identity | Supabase Auth with email/password, Google OAuth and guarded link recovery |
| Database | PostgreSQL with versioned SQL migrations, constraints and RLS |
| Testing | Frontend/API Vitest, database pgTAP, local full-stack Playwright and Docker smoke |
| Automation | Five path-filtered GitHub Actions workflows |
| Hosting | Vercel frontend, Render API and Supabase Auth/database on a single accepted free-tier demo topology |

**Operational caveat:** names containing “staging” do not establish multiple isolated environments. Free-tier services are best effort, and the owner accepted the documented absence of automatic backup assurance for the disposable demo. See the [Architecture](architecture.md) and [Release and Risk Record](free-portfolio-release.md).

## Security and Privacy Boundaries

- Confirm user identity before protected operations; derive the owner from the verified Bearer token.
- Validate catalog values and names on the API and enforce the database's one-character/owner constraints.
- Keep Supabase admin credentials server-only; the browser uses a publishable key and per-user authentication tokens.
- Guard account deletion with explicit confirmation and fresh password verification.
- Keep generated exports free of private credentials; restrict stored character access to the owner.
- Treat automated tests, historical scanner grades and developer-reported hosted QA as **limited evidence**, not a guarantee of complete security, WCAG conformance or continuous uptime.

Session/recovery details: [Authentication and Recovery](auth-session-recovery.md). HTTP operations: [OpenAPI contract](../api/openapi.json).

## Non-Goals and Future Changes

The current product excludes combat, multiplayer, PDF exports, a custom administration dashboard, user-generated artwork, direct social publishing, multiple characters per account and mandatory paid cloud services.

Optional product expansions or operational hardening require **explicitly approved scope**, migration and backward-compatibility review as applicable, and appropriate regression checks. There is no authorization in this document to implement new features.

## Related Documentation

- [Documentation index](README.md)
- [Functional and non-functional requirements](requirements.md)
- [Product experience and visual specification](product-experience.md)
- [Customization catalog](customization-catalog.md)
- [Architecture](architecture.md) and [data model](uml/data-model.md)
- [Historical release decisions](free-portfolio-release.md) and [post-MVP engineering evidence](post-mvp-engineering.md)

This overview describes **Adventure Files only**. Changes to independent repositories, résumés and unrelated project plans are outside its scope.
