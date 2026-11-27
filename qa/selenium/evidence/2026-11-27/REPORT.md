# AF-09 — Final publication-candidate functional evidence

Date: 2026-11-27. Application baseline: `d1167db0551160bdb1d29d6bb5500025e04df0fc`. [Issue #62](https://github.com/AlexandroLeao/rpg-character-creator/issues/62) · [Jira AF-12](https://alexmilhomesaml.atlassian.net/browse/AF-12).

| Test | Result | Seconds |
| --- | --- | ---: |
| T01 languageAndAuthentication | PASS | 8.311 |
| T02 creationAndPersistence | PASS | 14.431 |
| T03 accountIsolation | PASS | 32.452 |
| Suite | 3 passed, 0 failures, 0 errors, 0 skipped | 55.227 |

Original V1 and the Page Object V2 also passed all three (53.475 s and 54.651 s, respectively); not a performance benchmark. The final module uses nested AuthPage and CharacterPage objects and distinct browser profiles. T01 switches EN/PT, rejects a wrong password, logs in and verifies English document language. T02 selects all six stages, saves, reloads and verifies the character heading. T03 creates separate characters, checks the empty second account, reloads both sessions and checks absence of the other character heading. The tests do not directly assert HTTP save status, database rows, exhaustive RLS, mobile layout, PNG export or editing. Existing suites remain separate.

Java 21, Maven 3.10.2, Selenium 4.54.0, JUnit 6.1.3, Surefire 3.5.4, Chrome and ChromeDriver 158.0.8127.88, Node 24.22.3, Supabase CLI 2.122.0. Two environment smoke tests also passed; the separate synthetic browser smoke is not counted in the functional three.

231 repository artifacts and 51 distribution JAR hashes were verified by the runner. 84 module JAR coordinates and 131 unique union coordinates returned zero OSV advisories at execution. This is dated, scoped evidence, not a guarantee about shaded libraries, browser, application npm dependencies or Docker images. Historical Guava 33.6.0-jre advisory in Maven 3.9.16 was avoided by replacing the distribution. Browser hashes are records of downloaded bytes, not independent signatures. Widevine is not used or redistributed. Dependency license declarations are recorded in the inventory; no blanket license certification is made.

Browser sandbox checks cover Seccomp-BPF, PID and network namespaces. The runner used a loopback-only namespace with fixed bridge ports 5173 and 54321. Four synthetic accounts created/deleted, no remaining containers or volumes, cleanup_ok=1, exit_code=0. Seven cached Docker images remained. No hosted target or deployment was used; Cloud Shell billing was not independently checked.

Final publication-candidate archive `af09-functional-results.UgSwhyPE.zip`: SHA-256 `241e6733400c7df0fb69d418bb0691fb9275b17375296880658339ecbe5dfdbe`; 38 entries, no CRC errors. Selected evidence copied byte-for-byte from that execution. Functional source SHA-256 `16fa0cc7055427fb80735d03c2f43f4b45acaa0602d33c8997a36917698a0669`. The XML is the sanitized report emitted by the runner, not the full raw Surefire XML. The final archive was cross-checked against the publication candidate: both Java sources, POM, bridge, local-stack and functional-launch scripts match byte-for-byte. The packaged launcher completed all three functional tests and both environment smoke tests on 2026-11-27, with `exit_code=0` and `cleanup_ok=1`. The final delivery updates documentation, dated evidence and its manifest only; no executable source or launcher was modified after this run. This does not establish reproducibility on a fresh machine or future tool versions. The earlier V2 archive `af09-functional-results.NbqYSdlr.zip` (SHA-256 `81a659d6ca86ff339b707f09830c9586c1d7237b87dc295399fd33ba026d9ac1`) remains historical evidence. Publication and owner acceptance are separate from local validation.
