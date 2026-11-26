# AF-03 — Auditoria do Newman 6.2.1 (26/11/2026)

Fonte: saída PowerShell enviada pelo proprietário, auditoria apenas do lockfile. O texto original tem algumas linhas intercaladas; o resumo e os registros foram recuperados, sem modificar a evidência original.

Total de entradas: 19; crítica: 1; altas: 12; moderadas: 6; baixas: 0.

| Pacote | Severidade | Direta? |
|---|---|---|
| @faker-js/faker | high | não |
| csv-parse | moderate | não |
| flatted | high | não |
| handlebars | critical | não |
| httpntlm | high | não |
| jose | moderate | não |
| lodash | high | não |
| newman | high | sim |
| node-forge | high | não |
| postman-collection | high | não |
| postman-collection-transformer | high | não |
| postman-request | moderate | não |
| postman-runtime | high | não |
| postman-sandbox | high | não |
| qs | moderate | não |
| serialised-error | moderate | não |
| underscore | high | não |
| uuid | moderate | não |
| uvm | high | não |

O npm sugere downgrade para Newman 4.6.1; não aplicado. Candidato 6.2.3 precisa de novo lockfile, auditoria e testes. Não usar overrides sem avaliar compatibilidade. Não há evidência de exploração nem auditoria da aplicação hospedada.

Referências: https://github.com/postmanlabs/newman/blob/develop/package.json ; https://docs.npmjs.com/cli/commands/npm-audit/ .

## Resultado da versão candidata 6.2.3

Auditoria recebida em 26/11/2026: 19 entradas (1 crítica, 12 altas, 6 moderadas). Não aprovada. Postman CLI 1.94.0 adotado na execução aprovada; auditoria npm do wrapper e binários opcionais sem ocorrências. Não demonstra ausência de vulnerabilidades internas.
