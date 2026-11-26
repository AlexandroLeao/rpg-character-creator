# AF-03 - Postman CLI 1.94.0 Runner and Evidence (November 26, 2026)

Reviewed technical delivery. Baseline: `d1167db0551160bdb1d29d6bb5500025e04df0fc`. The AF-02 collection is unchanged. Jira AF-6 / GitHub #55.

## Observed results

- Windows: Node 24.22.2 and Postman CLI 1.94.0; preflight 3/3 and report probe 3/3 against simulated local HTTP.
- Cloud Shell: Docker 29.9.3, Node 24.22.3, npm 11.19.1, Supabase CLI 2.122.0 (official Node and Supabase checksums verified in terminal). Linux probe 3/3.
- Compiled Express, disposable Supabase Auth/PostgreSQL and two synthetic accounts. Real collection: 22/22 responses, 65/65 assertions, zero failures, zero skipped assertions. Exit 0. Cleanup confirmed; `docker ps` and `jobs -l` had no entries in the supplied terminal output.
- Newman 6.2.1 and 6.2.3: 19 npm findings each (1 critical, 12 high, 6 moderate); blocked as new executors. Historical AF-02 evidence remains valid within its tested scope.
- Postman CLI: 6 pinned npm packages (wrapper and five optional platform binaries); zero npm audit findings on the test date. This is not an internal binary audit and does not establish absence of telemetry. `--report-events=false` and a temporary home reduce exposure; total network isolation is not guaranteed.

## Reproduction (only when necessary and after reviewing resource usage)

The runner remains byte-for-byte identical to the tested runner. `package-lock.json` is the exact lockfile generated during the successful run. The lockfile reuse path already existed in `run.sh` but has not been exercised again in the full laboratory. A new run is not required to preserve the previous evidence.

```bash
bash run.sh d1167db0551160bdb1d29d6bb5500025e04df0fc
```

Use only disposable Linux with Docker, at least 7 GiB free in /tmp, free local ports and no running containers. No Web Preview, Postman login, linked Supabase project or hosted credentials. The runner checks the collection and SHA, resolves or reuses the lockfile, requires zero npm audit findings, installs the CLI without lifecycle scripts and validates its version. Audit, network, count or cleanup failures prevent acceptance. Do not bypass gates. Do not use `docker prune` or `supabase stop --all`. Raw reports and synthetic credentials are temporary; share only sanitized output.

Offline checks: `node --test audit-gate.test.cjs evaluate.test.cjs`; `node check-lock.cjs package-lock.json`; `sha256sum -c collection.sha256`; `bash -n run.sh`. The five received evidence files in `evidence/` are unchanged. `SHA256SUMS.txt` records the integrity of this documentation revision and its artifacts. The audit date does not guarantee the same result in future runs.

## CI and publication

No new workflow was installed or triggered. Future manual CI must be reviewed and approved before creating a workflow, use only `workflow_dispatch`, verify budget and Docker availability, use an explicit SHA and preserve only sanitized reports. Do not enable push/PR triggers or use paid runners.

AF-03 was published on `test/af-03-postman-cli` at commit `3ecde55360d6d7065f6964708462e23b79f217a2` and accepted on November 26, 2026. The post-push checks found 394 GitHub Actions runs (unchanged), no AF-03 Vercel deployments and unchanged main/production. Exact billed usage was not accessible. Jira AF-6 and GitHub #55 were closed; AF-04 was initiated. Main integration and a new full run with the frozen lockfile remain deferred. No merge or additional deployment is authorized by this record.

See [Newman audit](NEWMAN_AUDIT.md). Original Portuguese documentation and the original package manifest remain available at the immutable delivery commit above.
