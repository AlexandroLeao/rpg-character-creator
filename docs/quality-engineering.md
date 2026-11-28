# Quality engineering and delivery evidence

This index records the owner-accepted Adventure Files roadmap (November 25–28, 2026). It distinguishes application delivery from independent laboratory work. The original application baseline for AF-02–AF-09 is [`d1167db`](https://github.com/AlexandroLeao/rpg-character-creator/commit/d1167db0551160bdb1d29d6bb5500025e04df0fc); these suites have not been rerun against the published AF-10 revision.

## Acceptance status

**10 of 10 stages accepted and closed**, within their approved scopes (November 25–28, 2026). The roadmap contains 17 technical items; 16 were exercised or delivered as planned, and Newman was evaluated but not selected. AF-03 was accepted using Postman CLI as its primary runner. The baseline application, isolated engineering laboratories, and published OAuth feature are distinct types of delivery. No outstanding item below invalidates the recorded acceptance; future releases must still meet their applicable verification gates.

## Roadmap deliveries

| ID | Scope | Recorded result and disposition | Evidence |
| --- | --- | --- | --- |
| AF-01 | Jira / Kanban | Three epics, ten tasks, four-column workflow; accepted | [Issue #53](https://github.com/AlexandroLeao/rpg-character-creator/issues/53) |
| AF-02 | Postman | 22 requests, 65 assertions passed; accepted laboratory | [Delivery](https://github.com/AlexandroLeao/rpg-character-creator/tree/19919cf95cd48904ca20377cd27f8a53167918af/docs/qa/af02), [#54](https://github.com/AlexandroLeao/rpg-character-creator/issues/54) |
| AF-03 | Postman CLI / Newman | 22 requests, 65 assertions passed via Postman CLI 1.94.0; accepted; Newman 6.2.1/6.2.3 evaluated, not selected (19 dated audit findings each) | [Delivery](https://github.com/AlexandroLeao/rpg-character-creator/tree/decf0c04f6cf1a0b29146ad406d1d7f54d983fa5/docs/qa/af03), [#55](https://github.com/AlexandroLeao/rpg-character-creator/issues/55) |
| AF-04 | BDD / Cucumber / Gherkin | Six scenarios, 24 steps, 12 hooks passed; 23 offline checks; accepted | [Delivery](https://github.com/AlexandroLeao/rpg-character-creator/tree/3c7b0735fe02643ff39532ad2e315c5c6aa385ea/docs/qa/af04), [#56](https://github.com/AlexandroLeao/rpg-character-creator/issues/56) |
| AF-05 | Playwright cross-browser | Nine cases passed across Chromium, Firefox and WebKit; accepted; WebKit is not real Safari | [Delivery](https://github.com/AlexandroLeao/rpg-character-creator/tree/4c7df471e00be9b1f5936e884d0e83db560d8e5f/docs/qa/af05), [#57](https://github.com/AlexandroLeao/rpg-character-creator/issues/57) |
| AF-06 | Cypress | Three cases passed: two real persistence flows and one simulated write failure with real missing-record read; accepted | [Delivery](https://github.com/AlexandroLeao/rpg-character-creator/tree/f41315ba24135590fce616e1f314d56cab615df9/docs/qa/af06), [#58](https://github.com/AlexandroLeao/rpg-character-creator/issues/58) |
| AF-07 | Advanced SQL | 39 pgTAP, 14 integrity and eight concurrency checks passed; experimental query median 2.311 to 0.137 ms on synthetic data; index removed; accepted | [Delivery](https://github.com/AlexandroLeao/rpg-character-creator/tree/17c916d8d617b588dff416c2c1e192147c6d46b3/docs/qa/af07), [#59](https://github.com/AlexandroLeao/rpg-character-creator/issues/59) |
| AF-08 | OWASP ZAP | Bounded passive assessment and retest, 14 to seven alert instances (four medium, three informational); 316 unit passes, two integration skips; accepted with residual hardening | [Delivery](https://github.com/AlexandroLeao/rpg-character-creator/tree/d1dc6a487654f2f94bda6516bbfc214793ba4ddb/docs/qa/af08), [#60](https://github.com/AlexandroLeao/rpg-character-creator/issues/60) |
| AF-09 | Java 21 / Maven / Selenium / JUnit | Three functional and two environment tests passed, Page Objects; accepted | [Delivery](https://github.com/AlexandroLeao/rpg-character-creator/tree/570586eb7d9b3a3ae942ea3e6eb903028ff71ae4/qa/selenium), [#62](https://github.com/AlexandroLeao/rpg-character-creator/issues/62) |
| AF-10 | OAuth 2.0 / OpenID Connect | Google sign-in published and owner-accepted November 28; 34 QA tests and 36 later frontend candidate tests, separately recorded; residual operational limitations | [Release](af10-oauth-release.md), [#63](https://github.com/AlexandroLeao/rpg-character-creator/issues/63) |

The ten stages have recorded scoped acceptance; this is not a claim of 100% test coverage, integration or security. AF-02–AF-09 were deliberately delivered in separate branches with frozen manifests and evidence. The immutable links above are the canonical index; copying or merging those branches wholesale would duplicate artifacts and potentially overwrite branch-specific deployment controls. Any port to the current runtime requires separate review and validation. AF-07's historical commit message incorrectly refers to AF-06; [the acceptance record](https://github.com/AlexandroLeao/rpg-character-creator/issues/59) explains the metadata defect. Preserve history.

## Standard checks

See [post-MVP engineering](post-mvp-engineering.md) for the November 12 baseline (183 frontend, 133 API, 39 pgTAP and three Chromium scenarios, plus Docker smoke). These are separate historical runs, not a combined current result. The later AF-10 release record contains its own narrower validation. Do not aggregate overlapping assertions or claim that the laboratory suites run automatically in CI.

## Maintenance backlog (post-acceptance)

The accepted roadmap is complete. These follow-ups are deferred maintenance or future-release gates, not missing evidence for the accepted stages. Security risks remain explicit and should be prioritized when relevant. No blanket rerun or production change is required solely to close the roadmap.

| Follow-up | When to revisit |
| --- | --- |
| Security hardening | [#61](https://github.com/AlexandroLeao/rpg-character-creator/issues/61): investigate CSP/SRI and suspicious-comment evidence, authenticated browser/Auth verification, review and retest candidate fixes before integration. |
| Migration reconciliation | Reconcile AF-10 manually applied SQL with a versioned migration history and clean disposable stack; verify legacy compatibility and restrictive RLS before any hosted change. |
| Regression and dependency review | For relevant runtime changes, run applicable suites, review lockfiles/advisories and pin a compatible reviewed Supabase CLI version. Add a machine-readable OAuth contract if needed. |
| Operational verification | Direct Render/proxy no-store check; controlled restore rehearsal; SMTP and Google-only account lifecycle evidence when authorized. |

No production changes, paid resources or new test runs are implied by this index. Documentation closeout: [#64](https://github.com/AlexandroLeao/rpg-character-creator/issues/64). Future maintenance: [#66](https://github.com/AlexandroLeao/rpg-character-creator/issues/66); licensing remains an owner decision. Exact billed usage was not independently audited.
