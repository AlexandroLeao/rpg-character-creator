# AF-07 — Advanced SQL laboratory (verified local execution)

Jira: [AF-10](https://alexmilhomesaml.atlassian.net/browse/AF-10). GitHub: [#59](https://github.com/AlexandroLeao/rpg-character-creator/issues/59). AF-06 accepted at `f41315ba24135590fce616e1f314d56cab615df9`. Application baseline: `d1167db0551160bdb1d29d6bb5500025e04df0fc`. The two migration files, two existing tests and configuration are verified by Git blob identifiers before changing only the disposable checkout's project ID. No application migration is proposed.

## Status and acceptance

Local execution accepted on November 26, 2026. The 15 offline evaluator checks passed, followed by 61 real database checks (39 baseline pgTAP, 14 supplemental, 8 concurrency), analytics and the benchmark. Original sanitized reports and terminal cleanup were independently reviewed. Publication is still subject to remote scope and deployment checks.

| Work | Required outcome |
|---|---|
| Baseline | Unmodified pgTAP files: 24 + 15 assertions, no skips/TODO/failures |
| Volume | 12,000 fictional accounts; 10,000 characters; 2,000 without a character; eight equally populated classes |
| Analysis | CTE, left join, dense rank, window sum and row number; expected aggregate values |
| Integrity and RLS | 14 additional markers: unique owner, exact constraint SQLSTATEs, timestamp trigger, savepoint, owner scope, cross-owner write denial, anonymous denial, FK cascade and outer rollback |
| Concurrency | Eight checks across commit and rollback cases, with separate real database connections, `55P03` lock timeout and `23505` duplicate violation |
| Benchmark | Existing owner lookup; experimental class-feed query, three measured runs per phase, one warmup per phase, JSON plans/buffers, same ordered result fingerprint and experimental index size; index removed |
| Cleanup | Zero fictional rows after SQL cleanup, then stop only the disposable project; no containers remaining |

## Verified evidence — November 26, 2026

The initial attempt stopped safely at the 7 GiB disk gate (5.2 GiB available, exit 2, no stack started). The owner removed only seven identified, unused AF-06 Supabase image caches, recovered 9.8 GiB and reran the unchanged candidate. PostgreSQL 17.11, Supabase CLI 2.122.0 (release checksum verified), Docker 29.9.3 and Python 3.12.3. Five baseline blobs matched. The original candidate ZIP SHA-256 was `1f457c4f5bbfca8d3f067aa7ff2eb15477b6bc5337e63a0a119af657eabcaa7e`; the original evidence ZIP SHA-256 was `1615c2110be4f5cd12d1489ffe2be00184d00c24057c4d20c9e851a9513035b6`. All twelve original reports are retained byte-for-byte in `evidence/final/`.

- 24/24 RLS and 15/15 six-stage pgTAP assertions, 14/14 integrity/transaction/RLS checks and 8/8 concurrency checks. All eight classes had 1,250 characters (12.5% each, tied rank 1), 2,000 accounts without a character, eight latest-per-class results. Synthetic data are not representative of production users.
- Separate sessions demonstrated an invisible uncommitted row, lock timeout `55P03`, duplicate rejection `23505` after commit, successful insertion after rollback, and one committed row per owner. This does not certify all race conditions.
- Existing owner lookup used `characters_user_id_key` (0.114 ms, 3 shared hits, 0 reads). Class-feed plans changed from Limit/Sort/Seq Scan to Limit/Index Only Scan using `af07_experimental_class_created_id_idx`. Before: 1,250 matching rows and 8,750 filtered rows; after: 20 returned rows, 20 heap fetches in the first measured plan. Index-only scan does not imply zero heap access.

| Sample | Before execution ms | After execution ms |
|---|---:|---:|
| 1 | 2.397 | 0.131 |
| 2 | 2.276 | 0.199 |
| 3 | 2.311 | 0.137 |
| Median | 2.311 | 0.137 |
| Median shared blocks (hits + reads) | 206 | 6 |

The measured execution median decreased by 94.1% (16.9x ratio); shared blocks decreased by 97.1%. All measured shared reads were zero (warm cache); planning time is separate. The experimental index occupied 516,096 bytes (504 KiB). The runner verified the ordered ID fingerprint of the result, which establishes equivalence of the selected IDs, not an independent comparison of every column. The index was removed and synthetic rows remaining were zero. The owner terminal confirmed `exit_code=0`, `stack_attempted=1`, `cleanup=confirmed`, `stage=complete`, no containers and no shell jobs. The report contents support this one local run; they do not certify hosted configuration, cold-cache performance or actual account billing. No new production migration recommended.

## Run (Linux x86_64, Google Cloud Shell)

Check the available free Cloud Shell quota before proceeding. Do not provision a VM, enable billing, install OS packages or change any existing project. Requires a working local Docker socket, Git, curl, Python 3 standard library, Bash, sha256sum and at least 7 GiB free under `/tmp` (6 GiB after CLI setup). Stop if any existing containers or local Supabase ports are detected. Existing unused image cache may be retained if storage suffices. Never use a global Docker prune. Use a fresh shell session rather than interfere with other work.

```bash
sha256sum -c SHA256SUMS.txt
PYTHONDONTWRITEBYTECODE=1 python3 test_lab.py
bash run.sh d1167db0551160bdb1d29d6bb5500025e04df0fc
```

The runner downloads Supabase CLI 2.122.0 from its official release and verifies the release checksum; no system installation. `supabase db start` starts only the disposable local database using the project's original migration history. The runner expects the PostgreSQL image observed in earlier AF local runs (`public.ecr.aws/supabase/postgres:17.11.0.006`), checks the unique container name and image, and records actual image identity and server version. A mismatch stops execution for review. `psql` runs inside that container against its own loopback address using the default disposable local credential, never a hosted URL. The database must be empty with the two expected migrations. The existing pgTAP scripts are run directly through psql, with exact TAP plans/numbering and failure/skip/TODO checks (not a new `supabase test db` CI run). Their fictional inserts are rolled back. The seed is deterministic and intentionally committed so separate sessions can see the same data. All synthetic records are removed before shutdown; the unique stack is destroyed even on a test failure. No login, link, db push, db reset, hosted SQL editor, external credentials or CI.

## Workload and interpretation

The existing unique owner constraint already creates a supporting B-tree index. The class-feed query is a **hypothetical analytical workload**, not an existing product endpoint or a recommendation to modify the hosted schema. `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` executes only SELECT queries. The experimental `(character_class, created_at DESC, id)` index is created only in the disposable DB. Compare actual plan node types, index usage, median execution time and shared blocks (hits + reads), preserving all six individual measurements and both plan sets. Cache state, tiny absolute timings, synthetic distribution, index maintenance cost, and the absence of production traffic limit interpretation. No guaranteed improvement; even no improvement is a valid result if measurements are complete. No forced planner settings. No production index migration.

SQL assertions exercise database enforcement, not real JWT signature verification. `SET LOCAL ROLE authenticated` and synthetic JWT subject settings emulate roles; the actual API token handling was addressed in earlier AF work. The original schema allows NULL motivation for legacy compatibility; the API requires motivation for new saves. Do not treat NULL as a database defect. The timestamp trigger uses transaction time (`now()`), not a wall-clock assertion. Cross-account reads/updates/deletes, immutable ownership and foreign-key deletion are scoped to FR-08, BR-03, BR-05, FR-38 and NFR-02/03; neither the experiment nor these tests establish complete security coverage. The concurrency test proves conflict behavior for two attempted INSERTs on the same owner, not all API races, isolation levels or lost-update scenarios. The timed-out connection is closed, then a fresh connection retries after commit/rollback.

## Evidence and rollback

The report folder `af07-results.*` contains actual reports only when each stage succeeds: `cli.sha256`, `versions.txt`, `baseline-tests.json`, `analytics.json`, `integrity.json`, `owner-plan.json`, `plans-before.json`, `plans-after.json`, `benchmark.json`, `concurrency.json`, `summary.json`, `run-status.txt`. Preserve the entire report even on failure; do not rerun blindly. Console errors are categorized and do not print raw SQL errors, user credentials or secrets. The reports contain only synthetic IDs, aggregates and plans. After execution, check `run-status.txt`, `docker ps -a`, and `jobs -l`. On cleanup failure the isolated workdir is retained for diagnosis; do not share raw logs or run global cleanup. Successful cleanup may leave cached images. No changes to original repo or hosted database. Future publication must be branch-only under `docs/qa/af07/`, derived from accepted AF-06 with its own Vercel gate and `[skip ci]`; no main merge.

## Dependencies and references

No npm/pip dependencies are added. Supabase CLI MIT; PostgreSQL PostgreSQL License; pgTAP permissive PostgreSQL-style license. These are source-project license checks, not an exhaustive audit of the container or binary. Public release checksums verify downloaded bytes against the published checksum, not the entire supply chain. No paid resources requested; exact account billing and remaining Cloud Shell quota must be checked by the owner.

- https://github.com/supabase/cli
- https://www.postgresql.org/about/licence/
- https://pgtap.org/documentation.html#copyright-and-license
- https://www.postgresql.org/docs/17/using-explain.html
- https://www.postgresql.org/docs/17/index-unique-checks.html
- https://www.postgresql.org/docs/17/runtime-config-client.html
- https://supabase.com/docs/reference/cli/supabase-test-db
- https://docs.cloud.google.com/shell/docs/quotas-limits
