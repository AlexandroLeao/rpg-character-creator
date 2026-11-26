# AF-05 — cross-browser regression lab (verified delivery)

Jira AF-8 / GitHub #57. Application baseline `d1167db0551160bdb1d29d6bb5500025e04df0fc`. The full application matrix passed on November 26, 2026 in a disposable Linux Cloud Shell laboratory. Publication and administrative closure are tracked separately. Existing three E2E cases are reused from the exact baseline Git blob `2bc4ab5aa7d32da3971e429fb1a9e4bb72c02a7d`; the local checkout alone receives two narrowly scoped changes: Firefox disables unsupported `isMobile` while retaining 390×844 viewport and touch, and the manually created second context blocks service workers. No business assertions are removed. The original package manifest and frozen lock are verified before installation. Playwright 1.65.0, three dependencies; fresh audit must report zero findings. This is not a browser security certification.

| Test ID | Existing scenario | Expected executions |
|---|---|---:|
| 1 | Six stages, simulated first-save 503, real retry, persistence after reload/login, edit, PNG signatures and dimensions (1080×1920 and 1080×1350) | 3 |
| 2 | Two real isolated local accounts and independent browser sessions | 3 |
| 3 | PT/EN, invalid and valid login, narrow viewport overflow check | 3 |

One worker, no retries, no screenshots, videos or traces. Chromium and WebKit support mobile emulation; Firefox tests a narrow viewport and touch, not full mobile emulation. WebKit is not real Safari; PNG header/dimension checks do not certify visual equivalence. The first save failure is intentionally simulated, subsequent save and persistence are real. This is not full regression or security coverage.

## Run in the existing temporary Linux Cloud Shell session

Confirm previous WebKit preflight cleanup and available free quota. Temporary Ubuntu dependencies must already be installed. Do not use sudo inside this lab, create paid resources, expose Web Preview, link hosted Supabase, or run Docker prune. Require no existing containers, at least 7 GiB free at entry and 6 GiB before stack start. Exact baseline checkout, official Node and Supabase checksums, fresh audit, then install/probe all three engines in temporary paths. Start a unique local Supabase project, Express and Vite on loopback. Execute one engine at a time, deleting its temporary browser cache after its run; stop the disposable stack on exit. Reports contain only allowlisted outcomes, versions, audit summary, original lock, and cleanup status. Raw logs and credentials remain temporary and are removed. Stop if any gate fails. Do not upload raw logs. No automatic CI, deployment, merge or application code change is authorized.

```sh
bash run.sh d1167db0551160bdb1d29d6bb5500025e04df0fc
```

Acceptance requires 9/9 tests, three engines, no retry/skip/failure, process exit 0 and verified cleanup. On failure, sanitized categories may not identify the exact failing assertion; do not infer a product defect from environment failures. Inspect the emitted `af05-results.*` directory and confirm `docker ps -a` and `jobs -l`. Preserve original results for review before publication. Browser-only historical evidence under `evidence/` is not application-test evidence. Offline tests cover the evaluator and synthetic reporter callbacks, not the real Playwright integration.

## Verified acceptance — November 26, 2026

| Engine | Browser version | Real E2E cases | Exit |
|---|---|---:|---:|
| Chromium | 158.0.8127.18 | 3/3 | 0 |
| Firefox | 159.0 | 3/3 | 0 |
| WebKit | 27.2 | 3/3 | 0 |

Total: 9/9, no failures, retries or skips accepted by the evaluator. Node 24.22.3, npm 11.19.1, Playwright 1.65.0, Supabase CLI 2.122.0, Docker 29.9.3, Ubuntu 24.04. The 12 offline tests and API TypeScript build also passed. The three browser launch probes passed immediately before the application matrix. The seven original sanitized reports are preserved byte-for-byte in `evidence/final/`. The archived lock SHA-256 is `c784c49a6ceb65596bb2309ff8c23a20dd17127a71bd28efd12f188c74140f71`; the audit summary reports zero findings for the three-package E2E graph only. The Windows audit is preserved separately.

Cleanup: the final run-status records exit 0, stack_attempted=1, cleanup=confirmed. The owner terminal also showed `docker ps -a` with header only and `jobs -l` with no entries. The earlier WebKit-only preflight cleanup was subsequently confirmed (exit 0, stack_attempted=0). Docker image cache may remain. Historical excerpts retain their original wording.

The initial WebKit launch lacked 21 shared libraries. After a failed APT download (stale indexes, seven HTTP 404 errors), the existing repository indexes were refreshed and the owner approved a targeted install of 114 new packages and five upgrades (four Mesa libraries and libssh-4), no removals. Installation exited 0; dpkg audit was empty. These changes affected only the temporary Cloud Shell environment. The official dependency dry-run still exited 1, but actual browser launch and application tests passed. For reproduction on a new instance, review current package availability and the interactive install plan first; do not blindly replay privileged commands or downgrade packages.

No hosted writes, CI runs, deployment or merge were required for the local test run. Exact billing was not independently available. This delivery preserves all executed scripts unchanged; only documentation and final evidence were added and the manifest regenerated.
