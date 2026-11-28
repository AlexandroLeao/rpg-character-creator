# AF-10 — OAuth 2.0 / OpenID Connect: production release record

**Date:** 2026-11-28. **Scope:** Adventure Files only. **Functional release:** published and owner-accepted; residual operational limits below. The application remains a free bilingual RPG character creator, not a playable game.

## Delivery and evidence

| Gate | Evidence |
| --- | --- |
| Approved hosted QA | Frontend `b895037e1497d05af2d191a80da958ec4e59b533`, Vercel `dpl_4Sie7FA6Z83j7k7Md5pP6AFYXnW8`: 34 tests / 4 suites and build passed. Owner confirmed visual QA, signup/login and link recovery. |
| Publication candidate | `696d385c4f7a41e610abc7aa049a76dea23106d3`. Isolated validation `dpl_NPkLAoUnNE9vafjnL86EkQm3uc25`: 36 frontend tests / 5 suites, API TypeScript and frontend build passed; three backend profile tests passed in prior validation. Not a complete new repository-wide CI run. |
| Data preservation | Owner reported AES-256 encrypted backup PASS, verified dump readability and SHA-256; separate restore not rehearsed. Retain encrypted offline copy privately. |
| Migration | `AF10_REHEARSAL_OK` with ROLLBACK, then `AF10_MIGRATION_OK` with COMMIT; two legacy accounts and zero characters preserved. Applied manually via TLS verified psql, not recorded as a Supabase CLI migration. Source: [rehearsal.sql](../qa/af10/release-production/rehearsal.sql), Git blob `c48c9830f1b0db302fc7ede3c0ce3e837d1dfcb3`; actual execution replaced final ROLLBACK with COMMIT and marker with AF10_MIGRATION_OK. Do not reapply. |
| Live release | [Public demo](https://adventure-files-staging.vercel.app/), Vercel `dpl_32kkRHRA1eXi83oxMqSrDsHWS1no` READY and alias verified; Render `dep-dc5jt6mc6qcc739bgnhg` live; health HTTP 200. Google audience External/In production per owner screenshots. |
| Acceptance | Owner confirmed production signup, sign-out and subsequent sign-in tests. SQL independently confirmed two legacy account origins, one Google identity linked to a legacy account, one v1 acceptance, zero active admitted sessions and pending flows at inspection. Two reported test addresses were absent; a separately created/deleted Google-only account cannot be reconstructed from the current inventory. Hosted QA independently had two Google accounts. No repeat destructive production tests requested. |

## Runtime and security

- Production uses `node dist/publicServer.js`, explicit public flags/origins, terms version `af10-terms-v1`, the original Supabase project and Render backend. QA is separate; its identities/receipts/secrets were not copied. Existing plans retained; no new paid subscription authorized. Exact final billing/usage not independently audited.
- Google OAuth uses the Supabase provider with openid/email/profile, no Gmail/Drive or offline access. The backend broker validates CAPTCHA, state/PKCE, identity, session and consent; encrypts short-lived flow data; requests Google token revocation before session delivery and reconciles failures. No provider tokens intentionally exposed to browser.
- Canonical origin and reset-password path plus `/api/oauth/callback` allowlisted. Public [terms](https://adventure-files-staging.vercel.app/termos) and [privacy](https://adventure-files-staging.vercel.app/privacidade) routes available. Do not claim Google brand verification or legal certification from publication status.
- Confirmed seven internal RLS tables without direct anon/authenticated DML grants, four owner policies on characters plus restrictive admission policy. Legacy password access remains supported. Account deletion requires authenticated identity and fresh password; Google-only users set a password through verified email recovery first. No weakening of deletion gate.
- Security advisor: seven INFO notices for intentionally private RLS tables without policies; authenticated SECURITY DEFINER admission predicate is required for RLS and uses caller UID/session claims, no arbitrary ID. Existing `rls_auto_enable()` event-trigger function is flagged for anon/authenticated EXECUTE; event-trigger return type is not a normal RPC. No privilege change made without separately reviewed scope. Leaked-password protection disabled; free-plan limitation previously recorded. See [advisor guidance](https://supabase.com/docs/guides/database/database-linter). Do not claim zero warnings or comprehensive audit.
- Recovery by email link is the owner-approved current UX, replacing the historical OTP-only instructions. QA end-to-end recovery owner-approved; live SMTP configuration and delivery to arbitrary external recipients were not independently inspected. Owner reported completing production tests, but Google-only recovery/deletion proof is not individually retained. Existing free-tier email delivery remains best effort.

## Operations and rollback

If a fault occurs, set Render `AF10_PUBLIC_ACCEPT_NEW_STARTS=false` and redeploy current public server; confirm it is live. Keep cleanup/reconciliation active and preserve admission policy, origins, accepted terms, accounts and characters. If needed, hide the frontend Google button using `VITE_AF10_PUBLIC_RELEASE=false` and rebuild; consider effects on public legal routes and existing Google users. Do not delete the AF10 schema, remove the restrictive policy, or revert to the baseline blindly after admitting Google accounts. Do not rotate the flow encryption key while encrypted flows remain. Restore only using a reviewed separate recovery plan. Avoid artificial keep-alive traffic and monitor free-tier quotas. No further feature changes or QA repetitions required for this functional release.

## References

- [GitHub issue #63](https://github.com/AlexandroLeao/rpg-character-creator/issues/63)
- [Jira AF-13](https://alexmilhomesaml.atlassian.net/browse/AF-13)
- [Historical publication preparation](../qa/af10/release-production/README.md)
