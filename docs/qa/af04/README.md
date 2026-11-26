# AF-04 — Disposable BDD Laboratory

Jira AF-7 / GitHub #56. Baseline: `d1167db0551160bdb1d29d6bb5500025e04df0fc`.

Status: technically accepted on November 26, 2026, following the corrected real Linux retest. The first full application execution was blocked on November 26, 2026: 27 passed, 3 failed and 6 skipped step/hook results; exit 1. The cause was not retained by the first runner. The diagnostic revision reproduced the same counts and identified the three failing scenarios. The tested retest revision corrected three test-side expectations against the approved source baseline and retains the diagnostic safeguards. The application code and Gherkin features are unchanged. Six scenarios (four browser scenarios, two API examples). Step definitions use the application's existing Portuguese UI selectors; the feature files, code identifiers and documentation are in English. These checks supplement, rather than replace, the existing Playwright and API regression suites. No TDD claim.

## Completed gate: dependency review

On Windows with Node 24 and npm 11, in this extracted directory:

```powershell
npm.cmd install --package-lock-only --ignore-scripts --no-audit --no-fund
npm.cmd audit --package-lock-only --ignore-scripts --json | Out-File -Encoding utf8 audit-af04.json
```

The reviewed lockfile is now included, along with the original audit in `evidence/audit-af04.json`. The lock contains 90 registry packages with SHA-512 integrity; the audit reported zero findings. Do not run `npm audit fix --force`. npm audit only covers known findings in the resolved npm graph. The new `dependency-gate.cjs` checks the exact lockfile SHA-256 and the audit report. Run `node dependency-gate.cjs package-lock.json evidence/audit-af04.json` and `node --test dependency-gate.test.cjs` to reproduce the offline review. Re-audit before a real laboratory run.

## Windows dry-run evidence and Linux execution

After review, use `npm ci --ignore-scripts --no-audit --no-fund` in an isolated environment and `npm run bdd:dry` to check Gherkin bindings. A dry run does not exercise the application or launch browsers. The owner reported Cucumber 13.3.0, 6 scenarios (6 skipped), 36 steps (36 skipped), exit 0. This comprises 24 expanded Gherkin steps plus 12 Before/After hooks. No application code ran. Check the counts explicitly; the dry-run exit code alone is insufficient. A full run requires the reviewed disposable Linux lab, compiled API at `127.0.0.1:3000`, Vite at `127.0.0.1:5173`, local Supabase Auth/PostgreSQL at `127.0.0.1:54321`, locally generated keys, `AF04_DISPOSABLE=YES_DISPOSABLE_ONLY` and the pinned Chromium build. The new lab launcher derives configuration from local CLI status, not hosted settings. Do not provide credentials manually or point to production. The first two real integration attempts failed; the corrected retest passed all six scenarios. A separate disk preflight was blocked before startup.

## Traceability

| Scenario | Requirements | Existing regression reference |
|---|---|---|
| Six stages, revisit, explicit save and reload | FR-13, FR-15, FR-28, FR-33, FR-08, FR-16 | e2e/tests/adventure.spec.mjs; web/src/CharacterSaveFlow.test.tsx |
| Cancel and update | FR-17, section 5.5 | web/src/CharacterEditing.test.tsx; e2e/tests/adventure.spec.mjs |
| Confirm deletion, preserve account | FR-18 | web/src/CharacterDeletion.test.tsx; api/src/routes/characters.delete.test.ts |
| Account isolation | BR-05 | e2e/tests/adventure.spec.mjs; api/src/integration/characters.local.test.ts |
| Missing/invalid credentials | FR-06 | api/src/routes/characters.authorization.test.ts |

No hosted resources, paid services, CI or deployment are required for the dependency gate. Publish only after review, with a dedicated protected branch. Windows and Linux dry runs and the corrected real Linux integration are confirmed.

## Disposable Linux execution

```bash
bash run.sh d1167db0551160bdb1d29d6bb5500025e04df0fc
```

Use an isolated Cloud Shell with Docker, at least 7 GiB available in /tmp, free local ports, and no active containers. Do not open Web Preview, create paid resources, link Supabase or enter any credentials. The launcher checks the manifest, obtains checksum-verified Node and Supabase CLI, re-audits the frozen BDD dependencies, validates Linux dry-run messages, and downloads only the pinned Chromium headless shell into temporary storage. It does not install system libraries with sudo. A failed browser preflight stops before the app or database is started. API and web dependencies use the existing baseline lockfiles, with lifecycle scripts disabled; the BDD audit does not certify the application dependencies or browser binary.

The launcher uses a detached baseline checkout and unique local Supabase project ID. It starts Express on 127.0.0.1:3000 and Vite on 127.0.0.1:5173; the browser permits only the local web/auth origins, blob and data URLs. The Cucumber message evaluator requires 6 scenarios, 24 business steps and 12 hooks with exactly one binding per step, no retries, no failed/skipped steps or hooks in a real run, and exit 0. The evaluator accepted the real Linux dry-run message stream. Its successful real-run path was verified by the corrected retest. Cleanup stops the disposable stack; no global Docker prune. Raw logs, credentials and message files stay in temporary storage and are removed. Only sanitized reports are retained. On failure the launcher writes failure-diagnostics.json with allowlisted scenario names, ordinal steps/hooks, statuses, fixed error categories and bounded source line numbers only. Never share raw logs or credentials. No CI, deployment, or hosted writes.

Unit checks: `node --test dependency-gate.test.cjs evaluate.test.cjs diagnostics.test.cjs` (23 tests); syntax checks and manifest verification are offline only.

## Diagnostic findings and retest scope

The November 26 diagnostic run confirmed two authorization examples and account isolation passed. Three UI scenarios failed (27 passed, 3 failed, 6 skipped step/hook results; exit 1). See `evidence/linux-diagnostic-run.txt` for the sanitized terminal excerpt. A separate preflight attempt stopped before startup because only 5.4 GiB was free; removing the seven identified disposable Supabase images restored approximately 10 GiB. No global prune was used.

- UI-1: original step 2, source lines 65/97, `toHaveValue` timeout. `web/src/CharacterClassStep.tsx` initializes and changes names using `toLocaleUpperCase` for the current language. Compare the exact normalized value; also verify the selected class and origin choices survive revisiting the stage.
- UI-2: original step 2, source line 101, `toHaveValue` timeout. The same uppercase expectation applies to a restored saved name (also documented by `web/src/CharacterEditing.test.tsx`). Verify the exact edited value before cancellation, preserve the original no-save and reload checks.
- UI-3: original step 5, source line 105, locator timeout. `web/src/CharacterDashboard.tsx` renders the nested sign-out action only in the saved state. `web/src/App.tsx` renders the empty-dashboard sign-out as `.auth-success > button`, outside `.character-dashboard`. Use that exact selector intersected with the Portuguese accessible button name `Sair`. Preserve the logout, start screen, reauthentication and create-character availability checks.

The source-confirmed test/implementation mismatches were resolved by the corrected real retest. The feature files, dependency graph, evaluator and application baseline remain identical. No test has been disabled or made optional; the retest still requires all six scenarios, 24 Gherkin steps and 12 hooks to pass. The existing 23 offline unit tests do not exercise the changed browser locators.

## Final technical acceptance — November 26, 2026

The owner supplied the five original sanitized reports in `evidence/final/`. Their ZIP was checked for integrity, exact entries and consistent scenario counts. The frozen lockfile matches the original reviewed bytes. The final run reported six passed scenarios (four browser scenarios and two API examples), 24 passed Gherkin steps, 12 passed hooks, zero failures, and exit 0. All 23 offline unit tests passed. The local stack stopped successfully (`cleanup=confirmed`); `docker ps -a` and `jobs -l` were empty in the owner's terminal. Docker images may remain cached.

Environment: Node 24.22.3, npm 11.19.1, Docker 29.9.3, Supabase CLI 2.122.0, Cucumber 13.3.0, Playwright 1.65.0, Chrome Headless Shell 158.0.8127.18. The tested baseline and executable scripts are unchanged. The original retest ZIP SHA-256 was `da16362424bcadf8e3a1bd3b3c98766541e783cb9771f6bf933bb50c6d4fefa2`. Earlier failure excerpts remain historical; their cleanup was subsequently confirmed.

The audit covered the 90-package BDD npm dependency graph, not the browser binary or all application dependencies. Windows execution was dry-run only. No hosted tests, full RLS coverage, retrospective TDD, or cross-browser claims. No new CI workflow or deployment was requested. Branch-only publication and administrative acceptance are pending until independently verified. No further full run is required to preserve this evidence.
