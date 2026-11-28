# Adventure Files — Documentation Index

**Repository:** `AlexandroLeao/rpg-character-creator`  
**System:** Adventure Files character creator (React, Express, Supabase)  
**Scope:** The implementation, approved requirements and historical engineering evidence **for this repository only**.

The [root README](../README.md) is the project entry point. The documents here provide deeper information without turning the README into an event log or mixing it with independent project plans.

## Document Map

| Topic | Document | Purpose |
| --- | --- | --- |
| Product | [Project Overview](project-overview.md) | Purpose, capabilities, scope and non-goals |
| Functional specification | [System Requirements](requirements.md) | Approved functional/non-functional requirements and acceptance behavior |
| UI and UX | [Product Experience](product-experience.md) | Detailed visual specification and interaction constraints |
| Customization | [Catalog](customization-catalog.md) | Approved character classes, fields, slugs and choices |
| Architecture | [System Architecture](architecture.md) | Application boundaries, data flow, authentication and deployment |
| Database | [Data Model](uml/data-model.md) | Entities, constraints, migration and RLS model |
| AF-10 release | [Google OAuth release record](af10-oauth-release.md) | Published runtime, acceptance evidence, security boundaries, rollback and residual risks |
| Auth | [Session and Password Recovery](auth-session-recovery.md) | Per-tab sessions, OTP recovery and deployment guardrails |
| Operations history | [Release and Accepted Risk Record](free-portfolio-release.md) | Dated MVP acceptance and free-tier risks |
| Engineering history | [Post-MVP Engineering](post-mvp-engineering.md) | R1–R5 implementation evidence, R2 pending live verification and deferred R6 |

## Component Guides and Contracts

- [Frontend setup](../web/README.md)
- [Express API setup and behavior](../api/README.md)
- [OpenAPI 3.1 specification](../api/openapi.json)
- [Supabase migration/RLS tests](../supabase/README.md)
- [Isolated full-stack Playwright](../e2e/README.md)

## UML Sources

- [Use cases](uml/use-cases.puml)
- [Authentication flow](uml/auth-flow.puml)
- [Save-character sequence](uml/save-character-sequence.puml)
- [Data-model description](uml/data-model.md)

PlantUML sources are maintained alongside the implementation. They represent the documented scope and should be checked when behavior changes.

## Documentation Maintenance Rules

1. **One project:** document Adventure Files code, API, schema, UI and deployments. A different repository's PRs, backlog, résumé work or learning plan are out of scope.
2. **Source of truth:** implementation code and versioned migrations define runtime behavior; `api/openapi.json` defines the published API description; requirements and catalogs record approved product contracts.
3. **Dated evidence:** distinguish successful local/CI checks, owner-reported hosted QA and unverified live-state claims. Historical test totals are not continuously current.
4. **Security:** never include keys, passwords, JWTs, OTPs, private account details or production SQL exports. Hosted database changes require explicit approval; documentation edits do not authorize them.
5. **Maintenance:** use clear headings, language-labelled code fences, relative repository links and accurate executable commands. Preserve historically accepted decisions rather than silently changing product scope.
6. **Validation:** check links, paths, endpoint names and environment-variable boundaries after editing. Document skipped tests accurately; text-only changes do not require application test execution.

The existing detailed specifications remain deliberately separate to preserve approved requirements and design history.
