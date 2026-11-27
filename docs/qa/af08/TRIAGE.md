# AF-08 passive triage — final local comparison, 2026-11-27

Evidence: initial blocked run, successful passive retest, header retest, dependency review and combined regression directories. Scope: fixed anonymous HTTP matrix, real local Express and built Vite frontend, mandatory loopback-only namespace. No production claims or active testing.

| Rule | Risk | Baseline | Header retest | Combined | Disposition |
| --- | --- | ---: | ---: | ---: | --- |
| 10020 | Medium | 2 | 0 | 0 | Observed missing anti-clickjacking header in bare Vite Preview. Existing Vercel DENY rule emulated locally; verified on both HTML pages, not hosted. Environment-specific finding, not proof of a production false positive. |
| 10038 | Medium | 2 | 2 | 2 | Genuine absent CSP on / and /reset-password, High confidence. Open: review report-only policy in browser, authenticate, export PNG, validate resource/connect origins before enforcement. |
| 90003 | Medium | 2 | 2 | 2 | High confidence SRI warning on HTML. Exact resource not retained; Google Fonts stylesheet is a candidate, not established attribution. Identify resource, evaluate licensed self-hosting or pinned stable hashes, test browser behavior. Open; no guessed hash. |
| 10021 | Low | 5 | 0 | 0 | Four bare-preview findings covered by existing Vercel nosniff config; one direct API health finding remediated by early Express middleware. All 13 observed responses have nosniff in final local run. Hosted behavior unverified. |
| 10027 | Informational | 1 | 1 | 1 | Low-confidence suspicious comment in built JavaScript; exact evidence not retained. No demonstrated leak. Open manual review, not a confirmed false positive. |
| 10109 | Informational | 2 | 2 | 2 | Modern web application; architecture observation, not a vulnerability. |
| Total | | 14 | 7 | 7 | 50% fewer instances; no suppression. |

Final severity counts: High 0, Medium 4, Low 0, Informational 3. Exact seven alert tuples match prior header retest; all 13 response body hashes match. The separate positive control is excluded from application totals. The dependency finding was remediated in exact candidate development lockfiles (both final audits zero); no production graph change, 316 unit tests passed, two Auth integration tests intentionally skipped. No exhaustive security certification. Residual CSP, SRI, comment review and authenticated/browser verification should be tracked separately subject to owner acceptance; do not silently close these findings or imply production remediation. See README for scope, licensing, evidence and rollback.
