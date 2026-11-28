# Adventure Files documentation

Start with the [project README](../README.md). This index separates active instructions, technical references, and dated delivery evidence.

## Getting started and operating the project

| Guide | Purpose |
| --- | --- |
| [Frontend](../web/README.md) | Local setup, commands and browser configuration |
| [API](../api/README.md) | Server setup, REST operations and container smoke |
| [Database](../supabase/README.md) | Local migrations, RLS and pgTAP |
| [Full-stack browser tests](../e2e/README.md) | Disposable local Playwright suite |
| [Authentication and recovery](auth-session-recovery.md) | Current session, recovery and OAuth boundaries |

## Product and technical reference

| Document | Purpose |
| --- | --- |
| [Project overview](project-overview.md) | Product scope and journey |
| [Requirements](requirements.md) | Approved product contracts |
| [Product experience](product-experience.md) | Visual and interaction specification |
| [Customization catalog](customization-catalog.md) | Approved character selections and identifiers |
| [Architecture](architecture.md) | Application boundaries, deployment and data flow |
| [Data model](uml/data-model.md) | Character schema and AF-10 extension |
| [OpenAPI 3.1](../api/openapi.json) | Standard Express REST contract |
| [OAuth broker reference](oauth-broker.md) | Published browser-mediated authentication interface |
| [Use cases](uml/use-cases.puml) · [Auth flow](uml/auth-flow.puml) · [Save sequence](uml/save-character-sequence.puml) | PlantUML source diagrams |

## Delivery and evidence

| Document | Purpose |
| --- | --- |
| [Quality engineering](quality-engineering.md) | Accepted AF-01–AF-10 deliveries, laboratory commits and maintenance backlog |
| [AF-10 release](af10-oauth-release.md) | Published Google sign-in, evidence, security and rollback |
| [Post-MVP engineering](post-mvp-engineering.md) | Historical R1–R5 baseline and deferred R6 |
| [Release and risk record](free-portfolio-release.md) | Historical MVP acceptance and free-tier risks |

## Maintenance

Use English for technical prose and retain bilingual product content where intentional. Prefer one authoritative document per topic, concise relative links, language-labelled code blocks and reproducible commands. Runtime code and versioned SQL define implementation; approved requirements define product intent. Date evidence, distinguish skipped tests and owner-reported checks, and never commit credentials, personal account data or database exports. Verify links and relevant contracts after changes; preserve historical acceptance and manifests. Historical runbooks are not current deployment instructions.
