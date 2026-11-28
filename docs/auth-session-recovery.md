# Authentication, sessions and password recovery

Current public behavior: [AF-10 release, November 28, 2026](af10-oauth-release.md). Email/password authentication remains supported alongside Google OAuth.

## Session behavior

- Supabase sessions are stored in per-tab `sessionStorage`. A unique per-page instance key avoids cross-tab broadcast changes; reload restores the stable per-tab session.
- Short-lived PKCE verifiers use `localStorage` for same-browser email callbacks; user sessions and refresh tokens are not stored there by this client.
- Normal sign-out uses local scope; successful password recovery uses global scope so other sessions must reauthenticate.
- A duplicated browser tab can inherit session storage. Test independent accounts by opening a blank tab and entering the URL, not Duplicate Tab.
- Previously stored legacy localStorage sessions are not migrated.

## Current recovery flow

1. Request password recovery using the registered email. Feedback must not disclose account existence.
2. Open the verified recovery link in the email. The application checks the recovery proof, account identity and session before allowing a password update.
3. Set a new password and reauthenticate. An ordinary authenticated session without recovery proof must not authorize the update.
4. Google-only accounts must establish a password through verified recovery before requesting account deletion.

Use the owner-approved link template and guarded password update. Older OTP and token-hash compatibility paths do not define the current user experience. The prior OTP-only configuration and November 3–4 evidence are retained in [the historical revision](https://github.com/AlexandroLeao/rpg-character-creator/blob/d1167db0551160bdb1d29d6bb5500025e04df0fc/docs/auth-session-recovery.md).

## Configuration

Use the intended stable HTTPS app origin, configure `VITE_AUTH_REDIRECT_ORIGIN`, Supabase Site URL and the allowed `/reset-password` redirect. For the public Google profile also allow the reviewed broker callback. Keep SMTP credentials in Supabase only; verify delivery and rate limits. Do not reuse QA credentials or activate the public profile on an unreviewed environment. See [OAuth broker](oauth-broker.md) for profile boundaries and [release record](af10-oauth-release.md) for rollback.

## Regression checklist (disposable accounts only)

- Independent sessions survive reload; signing out of one does not switch the other.
- Recovery feedback is neutral and the verified email link permits the intended account only.
- Missing, expired, replayed or mismatched recovery proof cannot authorize a password update.
- The recovered account's old password stops working and other accounts remain unaffected.
- Google sign-in, cancellation, consent, admitted session, sign-out and verified recovery/deletion are tested within the approved isolated environment.

These are acceptance checks, not a claim of a new run. Full SMTP configuration and delivery to arbitrary recipients were not independently audited.
