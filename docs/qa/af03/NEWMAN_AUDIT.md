# AF-03 - Newman 6.2.1 Audit (November 26, 2026)

Source: PowerShell output supplied by the owner, lockfile-only audit. Some lines in the original text were interleaved; the summary and records were recovered without altering the original evidence.

Total package entries: 19; critical: 1; high: 12; moderate: 6; low: 0.

| Package | Severity | Direct? |
|---|---|---|
| @faker-js/faker | high | no |
| csv-parse | moderate | no |
| flatted | high | no |
| handlebars | critical | no |
| httpntlm | high | no |
| jose | moderate | no |
| lodash | high | no |
| newman | high | yes |
| node-forge | high | no |
| postman-collection | high | no |
| postman-collection-transformer | high | no |
| postman-request | moderate | no |
| postman-runtime | high | no |
| postman-sandbox | high | no |
| qs | moderate | no |
| serialised-error | moderate | no |
| underscore | high | no |
| uuid | moderate | no |
| uvm | high | no |

npm suggested a downgrade to Newman 4.6.1; it was not applied. The 6.2.3 candidate required a new lockfile, audit and tests. Do not use overrides without evaluating compatibility. There is no evidence of exploitation or an audit of the hosted application.

References: https://github.com/postmanlabs/newman/blob/develop/package.json ; https://docs.npmjs.com/cli/commands/npm-audit/ .

## Candidate version 6.2.3 result

Audit received on November 26, 2026: 19 entries (1 critical, 12 high, 6 moderate). Rejected. Postman CLI 1.94.0 was adopted in the successful execution; npm audit of the wrapper and optional binaries reported zero findings. This does not demonstrate absence of internal vulnerabilities.
