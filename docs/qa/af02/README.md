# Adventure Files - AF-02 | Review Package

Repository: `AlexandroLeao/rpg-character-creator` only. Jira AF-5 / GitHub #54.

- Collection extracted without functional changes from the script executed on November 26, 2026 (22 requests). Its historical internal description still says "Not executed" because the exact artifact is preserved; the evidence report records the subsequent execution.
- Example environment with 11 empty values. Never populate shared values with real credentials.
- Historical smoke and collection scripts: run only in disposable Cloud Shell, with no running containers, free ports and sufficient disk space. The script clones `main` and stops if HEAD differs from `d1167db`; it is not a generic runner for future commits. AF-03 addresses this baseline restriction in a controlled manner.
- No production configuration, key, JWT, real-account password or Supabase status output is included.
- Newman was used only as the AF-02 collection executor. This alone did not complete AF-03.

## Version control

Published under `docs/qa/af02/` on the dedicated historical branch `test/af-02-postman` (commit `19919cf95cd48904ca20377cd27f8a53167918af`), without changes to the API, database, workflows or hosted infrastructure. The English documentation is maintained in the consolidated AF-03 branch. No merge or pull request is authorized by this record.

## Historical execution

The command used was `bash AF02_CloudShell_Collection.sh`. The script downloads checksum-verified binaries, prepares the laboratory and removes temporary files. Do not use existing data, expose public ports or perform global Docker cleanup.

**Current restriction:** the historical Newman executor is not approved for new runs following the AF-03 dependency audit. Use the reviewed AF-03 Postman CLI runner for future regression testing, subject to its documented gates.

See [execution evidence](EVIDENCE_2026-11-26.md).
