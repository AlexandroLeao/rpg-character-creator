# Adventure Files — AF-08 ZAP passive security assessment (verified local assessment)

## Scope and acceptance

Jira AF-11 / GitHub issue #60. AF-07 accepted at `17c916d8d617b588dff416c2c1e192147c6d46b3`; application baseline `d1167db0551160bdb1d29d6bb5500025e04df0fc`. Scope: capture and triage passive alerts from actual local Express and the built Vite frontend. No active scan, spider, browser, authentication flow, real accounts, Supabase stack, production requests, deployment, new CI, or merge. The existing Jira label OWASP ZAP is retained for traceability; ZAP is a separate project since August 2023.

The application HTML includes external canonical, social metadata and Google Fonts URLs; the fixed request driver does not resolve/follow them. It fetches only explicit loopback URLs, does not execute JavaScript or follow redirects, and refuses unplanned real HTTP messages and non-ancestor site-tree paths. The ZAP and app processes run in a fresh Linux user/network/PID namespace with only `lo` and no default IPv4/IPv6 route. The namespace is mandatory: if unavailable, stop and report, without host-network fallback or automatic sudo. The initial download/audit phase does access the official public GitHub, Node and npm registries; it does not send scan traffic. No hosted account or project credentials are used. No OS-wide changes. The local API rejects anonymous requests before contacting Auth; synthetic configuration points at an unused local port 9. A fresh runtime cannot claim authenticated or RLS coverage. This is a partial security assessment, not a penetration test or production certification.

## Tool and dependency gate

- ZAP 2.17.0 Linux tarball, published SHA-256 `efe799aaa3627db683b43f00c9c210aea0b75c00cc8f0a0f0434d12bb3ddde5a`; no add-on updates; Java 17+ required. Apache-2.0 project license. Published releases are unsigned; a matching checksum alone is not a security audit or a signature.
- Node 24.22.3, official checksum, temporary installation. Existing application package/lockfiles and selected sources pinned to 14 original Git blob hashes. The final runner uses the exact reviewed dev-dependency updates, with no production-graph changes and no lifecycle scripts during npm ci. Fresh npm audit v2 must be clean for both apps before installation; malformed/unavailable audit blocks runtime. npm audit is not a scan of Java or ZAP binaries/add-ons.
- Linux x86_64, Java 17+, Python 3, git/curl/tar/xz/ip/ss/unshare and at least 4 GiB available in /tmp. Check Cloud Shell's free weekly quota before starting; exact billing not available via integration. No Docker required or touched. If namespace setup or Java fails, send the terminal output; do not weaken the isolation.

## Run (owner, local Cloud Shell)

```bash
bash run.sh d1167db0551160bdb1d29d6bb5500025e04df0fc
```

The runner verifies manifest, baseline and tool integrity, evaluates 40 offline guard tests, verifies the exact candidate manifests and locks against the baseline, requires both fresh audits to report zero findings, installs their pinned dependencies without lifecycle scripts, and compiles both projects in isolation. The scanner starts in its own temporary home with a random management key and `-silent`, verifies its version, sets an explicit local context, enables passive-only-in-scope and verifies safe mode. The synthetic fixture at 127.0.0.1:18709 intentionally lacks anti-clickjacking protection; require the actual ZAP rule 10020 to be raised. The actual application uses a different fresh scanner home/session.

### Request matrix

| Target | Expected |
| --- | --- |
| Built frontend `/`, `/reset-password`, `/favicon.png`, local built JS/CSS references | HTTP 200; HTML identity verified for the two pages |
| Express `/api/health` | HTTP 200, exact health JSON |
| GET, PUT and DELETE `/api/characters/me` without authorization | HTTP 401, exact generic response, `Cache-Control: no-store` |
| DELETE `/api/account/me` without authorization | HTTP 401, generic response, `Cache-Control: no-store` |
| GET fixed nonexistent API path | HTTP 404, generic response |
| OPTIONS `/api/characters/me` with allowed and unallowed local origins | HTTP 204; correct CORS allow-origin behavior and private-route cache policy |

No valid credentials or destructive authorized operation is issued. All API checks require no X-Powered-By. The scanner observes ordinary HTTP checks only; no active scan or generated attack payloads. Site-tree paths, exact proxied non-image method/path/status multiplicities and per-origin message counts are gated, passive queue must be drained for four consecutive polls, and all alert instances must be collected with bounded pagination and total verification. A collected alert is a candidate finding, not a confirmed vulnerability. A zero-alert report alone cannot pass the assessment.

## Evidence, triage and rollback

Retain only `af08-results.*` from the runner, containing fixed status summaries, version/checksum, sanitized audits, build status, synthetic probe, HTTP checks with allowlisted headers and body hashes (not bodies), passive alert IDs/risk/confidence/method/local URL (not raw evidence/attack/credentials), runtime and cleanup status. Do not upload the temporary ZAP session, logs, raw npm audit or any credentials. If blocked, preserve sanitized output and investigate before repeating. Temporary namespace, processes, checkout and downloads are removed after confirmed cleanup; no hosted rollback required. Any unconfirmed cleanup is reported rather than assumed.

Vite preview is not Vercel: compare observed missing headers against `web/vercel.json` (X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy and reset-password X-Robots-Tag). Do not dismiss an alert solely because it appears in a local preview, and do not infer hosted behavior from configuration alone. Explicitly distinguish configuration review, local reproduction, candidate remediation and retest. Further authenticated coverage may be designed separately using real disposable Auth/database, without external scan traffic. No proposed production change yet.

Initial preparation: 21/21 offline guard tests. See the chronological execution record below; no claim of a complete application security assessment.

References (reviewed 2026-11-26):
- https://www.zaproxy.org/download/
- https://github.com/zaproxy/zaproxy/releases/tag/v2.17.0
- https://www.zaproxy.org/docs/desktop/cmdline/
- https://www.zaproxy.org/docs/api/
- https://www.zaproxy.org/docs/alerts/10020-1/
- https://www.zaproxy.org/docs/nowaspzap/
- https://www.zaproxy.org/blog/2024-09-24-zap-has-joined-forces-with-checkmarx/

## First execution and history-gate retest (2026-11-27)

The owner terminal confirmed 7/7 original manifest entries, 21/21 original offline checks, loopback-only namespace, Java 21.0.12.1, Python 3.12.3, 14 pinned baseline blobs, Node 24.22.3/npm 11.19.1 and ZAP 2.17.0 checksum checks. Both builds succeeded; each npm audit reported nine moderate package findings and no high or critical findings. The positive-control rule 10020 was observed in a separate session. All 13 planned application HTTP checks passed, but collection stopped at `UNPLANNED_HISTORY_PATH` (exit 1, cleanup confirmed). No final passive report was accepted. The exact offending path was not retained.

Review of the pinned ZAP source shows that CoreAPI `urls` traverses the Sites tree, and SiteMap constructs temporary references for intermediate nodes. This is a plausible explanation for the original block, not a verified attribution to a specific node. The revised gate permits only exact ancestors of already planned local URLs as structural tree metadata; no new request is sent. A separate, bounded CoreAPI `messages` read validates each proxied non-image method, exact planned path, response status and multiplicity. Temporary references (type 0), if returned, may only represent GET requests to exact ancestors and do not count as real requests. The image exclusion is explicit because CoreAPI omits image messages; the favicon remains checked by the original HTTP request and site-tree gate. Unknown message types, unexpected actual requests, missing or duplicated messages, external URLs and unexpected alerts still block. The report retains only planned method/path/status/count, structural URLs, fixed categories and counts, never raw messages. All original HTTP assertions, alert validation, download checks and mandatory network isolation are unchanged.

History-gate retest: 32/32 offline checks, then successful real execution with 14 alert instances, exact message matrix and confirmed cleanup. See preserved evidence/passive.

Source references for the revised gate:
- https://github.com/zaproxy/zaproxy/blob/v2.17.0/zap/src/main/java/org/zaproxy/zap/extension/api/CoreAPI.java
- https://github.com/zaproxy/zaproxy/blob/v2.17.0/zap/src/main/java/org/parosproxy/paros/model/SiteMap.java
- https://github.com/zaproxy/zaproxy/blob/v2.17.0/zap/src/main/java/org/parosproxy/paros/model/HistoryReference.java
- https://github.com/zaproxy/zaproxy/blob/v2.17.0/zap/src/main/java/org/zaproxy/zap/extension/api/ApiResponseConversionUtils.java

## Header remediation candidate

See TRIAGE.md. This variant stages a narrow Express nosniff middleware in a verified disposable checkout and emulates existing Vercel frontend headers in Vite preview. The Vercel config itself is unchanged and no hosted rewrite is executed. The original scanner scope and all HTTP assertions are preserved; exact header assertions and advisory-specific collection added. Run the same baseline command. The synthetic positive control is unchanged. Do not deploy the candidate or assume CSP/SRI findings resolved.

## Combined regression candidate (2026-11-27)

The header retest collected 7 alerts versus 14 before (10020 2→0, 10021 5→0). The subsequent dependency-only review resolved ESLint 10.15.0 and TypeScript ESLint 8.74.0, Minimatch 11.0.9; both candidate audits were zero. All 13 dependency-review reports and 16 header-retest reports are retained unmodified. The combined candidate reuses these exact package manifests/locks, independently rechecks their graph against the original checkout and verifies the SHA-256 hashes. Both fresh audits must be clean before either install. npm ci uses no lifecycle scripts; separate temporary npmrc files prevent the earlier double-loading issue. Lint, unit tests (only opt-in local Supabase integration suite may be skipped), build, and the unchanged passive request matrix run in the mandatory loopback-only namespace. No Auth/DB service, browser, active scan or hosted changes; no claim of complete security certification. No untested CSP/SRI changes. Preserve reports if any stage blocks. Run using the same baseline command. The combined runner was successfully executed in Cloud Shell on 2026-11-27; results below.


## Verified combined regression — 2026-11-27

Owner execution report `af08-results.aZtx2Udz`, dated `2026-11-27T13:17:09.378952+00:00`. Original archive SHA-256 `fca249eaaf56d00783fff09de279683206f95f4c4428dc10dc7f309942de1f85`; all 22 original report files preserved in `evidence/combined-regression/`. CRC, exact file list, status, headers, response hashes, rule identities, audit and graph consistency checked. Original tested combined bundle SHA-256 `6f7b17c0eea68c5245d1f72216dc9a10e72c81d6e1ce56d8279641ae849b6658`. Final bundle changes documentation and manifest and adds original reports; executable source and prior report bytes unchanged.

| Check | Actual result |
| --- | --- |
| Original combined manifest | 66/66 |
| Offline guard tests | 40/40 |
| API Vitest | 133 passed; 2 intentionally skipped (opt-in real Auth integration) |
| Web Vitest | 183 passed; 0 skipped |
| ESLint and build | Both apps exit 0 |
| npm audits | API 0, web 0; exact reviewed locks |
| HTTP checks | 13/13; all nosniff |
| Passive history | Exact 12 non-image real messages; one image exclusion; six temporary references |
| Passive alerts | 7 instances: 0 High, 4 Medium, 0 Low, 3 Informational |
| Cleanup | exit 0, runtime attempted 1, confirmed, stage complete; owner jobs empty |

All 13 observed response-body SHA-256 hashes match the prior header retest. The final seven rule/method/URL/confidence/risk tuples match the header retest exactly. The scanner was safe/passive-only, no active scan or spider, and the separate positive control detected rule 10020. This supports regression stability only for the measured HTTP scope. Existing JavaScript chunk-size warning remains nonblocking.

### Dependency review

The original audits each reported nine moderate package findings from the same Minimatch advisory `GHSA-g3hv-75wg-m249` / `CVE-2026-118764`, not 18 distinct vulnerabilities. All flagged packages were dev-only. The first lock-only attempt stopped because npm 11.19.1 rejected identical `/dev/null` user/global config paths (exit 1, stage api_resolve, installation_executed=0, owner status). Separate empty npmrc files corrected the issue. The second lock-only run passed without installing anything. Exact four reviewed files are in evidence/dependency-review; the final runner stages them in a fresh checkout, compares the original production graph, audits again before npm ci --ignore-scripts and verifies exact hashes after installation. ESLint 10.15.0, TypeScript ESLint 8.74.0, Minimatch 11.0.9; 18 changed dev entries per app, no install-script flags among changed entries. The declared licenses are MIT (14), BlueOak-1.0.0 (2), Apache-2.0 (1), ISC (1) per app; metadata review only. The final audits are time-specific, not an enduring absence-of-vulnerabilities guarantee.

### Publication and rollback

Publish evidence, runner and reviewed candidate files under `docs/qa/af08/` only, plus a branch-specific disabled deployment gate in `web/vercel.json`. No application source, root package manifest/lock, hosted database, or deployment is modified by publication. The actual Express candidate can be reproduced by `apply_headers.py` (original blob `88ba4ee16dcf1e20ce67a1a3872f2a990910924f`, tested candidate `8bcd3e282cad5e555290e1f24e11bc579304ce94`), and exact dependency candidates by `candidate_dependencies.py`; both apply only to a pinned disposable checkout. Any application integration/merge is a separate reviewed decision. Rollback of the lab is removal of its disposable checkout after cleanup; no hosted rollback necessary. Do not merge main or force-push. Exact billing unavailable; no new paid resource requested.

### Residual risk and acceptance boundary

See TRIAGE.md for the dated before/after disposition. CSP and SRI remain real open hardening items; suspicious comments remain unconfirmed, not a demonstrated leak or established false positive. Authenticated browser, real Auth/database integration (two intentionally skipped tests), TLS/hosted behavior, active scan, external resources and full application coverage were not assessed in this laboratory. Recommend separate browser-reviewed security hardening rather than speculative CSP/SRI changes. The local passive-assessment deliverable is ready for controlled publication; formal closure and disposition of residual work require owner review. No AF-09 advancement implied.
