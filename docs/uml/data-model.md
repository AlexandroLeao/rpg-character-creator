# Adventure Files — Data Model

> **AF-10 extension:** the character ownership relationship below remains in force. The published OAuth admission profile adds seven internal RLS tables without direct anon/authenticated DML grants and a restrictive admission policy alongside the four owner policies. The [release record](../af10-oauth-release.md) documents the manually applied SQL, security boundaries and migration-history limitation. This diagram represents the character domain, not the full OAuth schema.

**Scope:** Adventure Files PostgreSQL schema, ownership policies and approved character data contract. Historical hosted checks below do not prove the state of any different database. See the [documentation index](../README.md).

- **Project:** Adventure Files
- **Document type:** Entity relationship and data persistence specification
- **Status:** Implemented on `main` in the owner-accepted MVP; hosted schema/migration/RLS checks verified November 3–4, 2026. Initial release acceptance is recorded in closed Issue #24.

## 1. Entity Relationship Diagram

The following diagram represents the approved target data model.

The merged implementation includes the `motivation` field, updated validation and a version-controlled migration (`supabase/migrations/20261031000000_extend_characters_for_six_steps.sql`). Local tests passed; subsequent read-only inspection of the connected hosted Supabase project confirmed both expected migration versions and the updated table structure. This does not certify any future or different database instance.

```mermaid
erDiagram
    AUTH_USERS ||--o| CHARACTERS : owns

    AUTH_USERS {
        uuid id PK
        string email
        jsonb user_metadata
    }

    CHARACTERS {
        uuid id PK
        uuid user_id FK,UK
        varchar name
        text character_class
        text ancestry
        text background
        text weapon
        text artifact
        text personality
        text aura
        text companion
        text motivation
        timestamptz created_at
        timestamptz updated_at
    }
```

## 2. Source of Truth

### AUTH_USERS

The Supabase-managed `auth.users` table represents authenticated accounts.

Supabase Auth manages:

- Email addresses.
- Authentication credentials.
- Password verification.
- Email confirmation.
- Password recovery.
- Authentication sessions.

Signup does not collect an account display name. Existing optional auth metadata, if any, is not used by character records.

Authentication credentials are not duplicated in application-owned character tables.

### CHARACTERS

The application-owned `public.characters` table stores fictional RPG character information.

Each character contains:

- Name.
- Class.
- Ancestry.
- Background.
- Weapon.
- Artifact.
- Personality.
- Aura.
- Companion.
- Motivation.

The character record does not store authentication credentials or unrelated personal information.

### Relationship

One authenticated user may own zero or one saved character.

Every saved character belongs to one existing authenticated user.

The `user_id` field:

- References `auth.users(id)`.
- Is not nullable.
- Has a UNIQUE constraint.
- Determines character ownership.

### Delete Behavior

The approved foreign-key relationship uses `ON DELETE CASCADE`.

Deleting an authentication account also removes its associated character record.

Deleting a character does not delete the authentication account.

## 3. Approved Target Constraints

The following constraints describe the intended final database model.

| Column | Rule |
|---|---|
| `id` | UUID primary key, server-generated |
| `user_id` | UUID, not null, unique, references `auth.users(id)` |
| `name` | Trimmed fictional character name, 2–32 characters |
| `character_class` | One of 8 approved class slugs |
| `ancestry` | One of 6 approved ancestry slugs |
| `background` | One of 6 approved background slugs |
| `weapon` | One of 8 approved weapon slugs |
| `artifact` | One of 8 approved artifact slugs; `none` prohibited |
| `personality` | One of 8 approved personality slugs |
| `aura` | One of 8 approved aura slugs |
| `companion` | One of 8 approved companion slugs, including `none` |
| `motivation` | One of 8 approved motivation slugs for new API saves; nullable in the hosted schema to preserve legacy compatibility |
| `created_at` | Database-managed timestamp |
| `updated_at` | Updated on successful write |

The [Customization Catalog](../customization-catalog.md) defines the authoritative identifiers.

Display labels may be translated into Portuguese and English without changing stored values.

The database and API must enforce compatible validation rules.

## 4. Approved Catalog Changes

The six-stage character creator introduces changes to the existing catalog.

### 4.1. Artifact

The artifact category contains eight approved options.

Every new character must select one artifact.

The identifier `none` is not permitted.

The approved catalog replaces:

| Previous identifier | New identifier |
|---|---|
| `emerald-amulet` | `arcane-seal` |

The new value represents:

- Portuguese: Selo Arcano.
- English: Arcane Seal.

Other previously approved artifact replacements include:

- `shadow-crown` — Shadow Crown / Coroa Sombria.
- `chaos-orb` — Chaos Orb / Orbe do Caos.

### 4.2. Companion

The companion category contains eight approved options.

Companion requires an explicit selection.

The identifier `none` remains valid and represents a character without a companion.

The approved catalog replaces:

| Previous identifier | New identifier |
|---|---|
| `dragonling` | `dragon` |

The new value represents:

- Portuguese: Dragão.
- English: Dragon.

### 4.3. Motivation

Motivation is a new customization category introduced in Step 05 — Journey.

The database field is named:

`motivation`

Its approved identifiers are:

| Identifier | English | Portuguese |
|---|---|---|
| `protection` | Protection | Proteção |
| `freedom` | Freedom | Liberdade |
| `justice` | Justice | Justiça |
| `redemption` | Redemption | Redenção |
| `glory` | Glory | Glória |
| `knowledge` | Knowledge | Conhecimento |
| `revenge` | Revenge | Vingança |
| `adventure` | Adventure | Aventura |

Motivation must be selected explicitly during character creation.

The completed data model requires this value for newly saved characters.

## 5. Safe Database Migration Strategy

A version-controlled migration is present and has been exercised locally. Read-only inspection of the currently used hosted Supabase project subsequently confirmed its expected migration history, schema and owner policies. Inspect any **different** target database before applying changes; do not assume compatibility without fresh evidence.

Before introducing new constraints, the implementation must inspect:

- Existing database columns.
- Existing CHECK constraints.
- Existing character records.
- Existing catalog identifiers.
- Existing Row Level Security policies.
- Current API validation behavior.

### 5.1. Migration Preparation

Before changing the database:

1. Review the current SQL migrations.
2. Inspect the deployed character table.
3. Verify whether existing character records are present.
4. Identify records containing older artifact or companion identifiers.
5. Review backup and recovery options.
6. Prepare a version-controlled migration.
7. Review the migration before execution.

No existing character should be deleted merely because a catalog identifier changed.

### 5.2. Adding Motivation

The new `motivation` column requires compatibility with existing records.

A safe transitional approach may involve:

1. Adding the column as nullable.
2. Updating API types and validation to understand the new field.
3. Updating the frontend to collect Motivation.
4. Requiring Motivation for newly completed characters.
5. Allowing existing incomplete records to be loaded safely.
6. Providing a way to complete missing Motivation during editing.
7. Enforcing the final database constraint only after existing data has been addressed.

Existing characters must not receive an arbitrary Motivation value without an approved product decision.

### 5.3. Legacy Catalog Identifiers

Previously saved records may contain identifiers that are no longer selectable.

Examples include:

- `emerald-amulet`.
- `dragonling`.

The implementation must establish whether those values exist in stored records before deciding how to handle them.

Possible compatibility approaches include:

- Temporarily supporting legacy identifiers when reading existing records.
- Displaying their historical labels until the character is edited.
- Requesting an explicit updated selection during editing.
- Applying a reviewed migration when a mapping is confirmed to preserve user intent.

Old values must not be silently rewritten without verifying the intended compatibility behavior.

### 5.4. Final Constraint Enforcement

Stricter constraints should be applied only after:

- Frontend and API contracts are aligned.
- Existing data has been reviewed.
- Compatibility behavior is implemented.
- Relevant tests pass.
- The migration has been reviewed.

The final model must enforce the approved catalog values.

## 6. Row Level Security

Row Level Security must be enabled for `public.characters`.

Separate policies must enforce ownership.

### SELECT

The authenticated user may retrieve only their own character.

Condition:

```sql
auth.uid() = user_id
```

### INSERT

The authenticated user may insert a character only for their own account.

Condition:

```sql
WITH CHECK (auth.uid() = user_id)
```

### UPDATE

The existing record must belong to the authenticated user.

The updated record must remain owned by that same user.

Appropriate `USING` and `WITH CHECK` conditions must be enforced.

### DELETE

The authenticated user may delete only their own character.

Condition:

```sql
auth.uid() = user_id
```

The API must perform ordinary database operations using the verified end-user identity.

A privileged service-role connection must not bypass RLS for routine character operations.

Authorization tests must verify that User A cannot access or modify User B's character.

## 7. Character Save Rules

The completed character creator contains six stages.

| Stage | Fields |
|---|---|
| 01 / 06 — Identity | Class and name |
| 02 / 06 — Origins | Ancestry and background |
| 03 / 06 — Equipment | Weapon and artifact |
| 04 / 06 — Essence | Personality and aura |
| 05 / 06 — Journey | Companion and motivation |
| 06 / 06 — Final Review | Review and explicit save |

The final stage contains no new customization fields.

The complete character must be validated before persistence.

The API must:

- Verify authentication.
- Derive ownership from the authenticated session.
- Validate the character name.
- Validate all approved catalog identifiers.
- Reject missing required selections.
- Prevent duplicate character rows.
- Return safe validation errors.
- Preserve the existing record when an attempted update fails.

An explicit Save action is required.

Navigating to Final Review must not automatically create or update a database record.

## 8. Character Editing

Editing an existing character must:

1. Retrieve the authenticated user's saved record.
2. Populate the character creator with stored values.
3. Preserve selections while navigating between stages.
4. Allow approved customization changes.
5. Display the updated draft in Final Review.
6. Persist changes only after explicit confirmation.

Canceling the edit must leave the saved record unchanged.

For legacy records, editing must provide an appropriate path to resolve missing Motivation or outdated catalog identifiers.

## 9. Character Export

Adventure Files supports two approved PNG character-sheet formats. PDF export is out of scope.

| Format | Dimensions |
|---|---|
| PNG Story/Status | 1080 × 1920 pixels |
| PNG Portrait | 1080 × 1350 pixels |

All exports use the authenticated user's saved character record.

The exported content includes:

- Character name.
- Class illustration.
- Class.
- Ancestry.
- Background.
- Weapon.
- Artifact.
- Personality.
- Aura.
- Companion.
- Motivation.

Export generation is intended to occur in the frontend.

Generated files do not need to be persisted in PostgreSQL.

Exports must not include:

- Account passwords.
- Authentication tokens.
- Internal user identifiers.
- Private authentication metadata.

Generating or downloading an export must not modify the saved character.

## 10. Privacy and Application Design

Adventure Files minimizes personal data collection.

The account requires only the information needed for authentication and account management.

The fictional character record is separate from account credentials.

The application does not collect or persist:

- Sex.
- Gender.
- Gender identity.
- Selectable body type.
- Detailed avatar appearance data.

Character illustrations are static assets associated with character classes.

The application uses a fixed dark visual identity rather than a saved theme preference.

Character option identifiers remain language-independent.

Portuguese and English labels are presentation concerns, not database values.

## 11. Implementation and Hosted Verification

The approved six-stage model is implemented on `main`, including Motivation, catalog validation, protected character CRUD, one-character ownership rules, frontend/API tests, local Supabase RLS and real Auth integration tests, and the two PNG exports.

On November 3–4, the developer supplied read-only hosted SQL results showing:

- Both expected migrations (`20261028000000`, `20261031000000`) registered.
- `rowsecurity = true` for `public.characters`, with owner-scoped SELECT/INSERT/UPDATE/DELETE policies.
- The expected 14 columns and a nullable Motivation field for historical compatibility.
- **2 characters total; 0 rows with missing Motivation** at that specific inspection.
- Developer-reported negative cross-account and immutable-field API checks passed. These are reported manual results, not a third-party security assessment.

No migration or database data change is indicated by these checks. Future environments still require their own safe verification. The initial demo's owner acceptance, security evidence and deferred operational risks are documented in closed Issues #24 and #31. See the [historical free portfolio release runbook](../free-portfolio-release.md).

## 12. Related Documents

- [Project Overview](../project-overview.md)
- [Requirements](../requirements.md)
- [Product Experience](../product-experience.md)
- [Customization Catalog](../customization-catalog.md)
- [Architecture](../architecture.md)

Adventure Files must preserve data ownership, application security, and compatibility while evolving toward the approved six-stage character creator.
