# AF-02 — Evidência de execução (26/11/2026)

Fonte: saída de terminal fornecida pelo proprietário no chat; não executada novamente pelo assistente.

- Baseline: `d1167db0551160bdb1d29d6bb5500025e04df0fc`.
- Google Cloud Shell; Node 24.22.3, npm 11.19.1, Docker 29.9.3, Supabase CLI 2.122.0, Newman 6.2.1.
- Build TypeScript aprovado. Smoke Express sem autenticação: 5/5 (execução separada).
- Coleção: 22/22, respostas 22/22, 65 asserções, 0 falhas, 0 ignoradas, 0 falhas gerais.
- Duas contas locais descartáveis; Supabase Auth/PostgreSQL e Express reais; nenhum serviço hospedado testado.
- Encerramento do stack e limpeza de arquivos temporários reportados; imagens Docker podem permanecer em cache.

| Caso | HTTP esperado | HTTP observado | Asserções | Resultado |
|---|---:|---:|---:|---|
| 01 — Health | 200 | 200 | 2 | PASS |
| 02 — GET sem token | 401 | 401 | 3 | PASS |
| 03 — GET token inválido | 401 | 401 | 3 | PASS |
| 04 — PUT sem token | 401 | 401 | 3 | PASS |
| 05 — DELETE personagem sem token | 401 | 401 | 3 | PASS |
| 06 — DELETE conta sem token | 401 | 401 | 3 | PASS |
| 07 — Login local A | 200 | 200 | 2 | PASS |
| 08 — Login local B | 200 | 200 | 2 | PASS |
| 09 — A sem personagem | 404 | 404 | 3 | PASS |
| 10 — A cria personagem | 201 | 201 | 3 | PASS |
| 11 — B não enxerga personagem A | 404 | 404 | 3 | PASS |
| 12 — A leitura | 200 | 200 | 3 | PASS |
| 13 — A nome inválido | 400 | 400 | 4 | PASS |
| 14 — A campo de propriedade proibido | 400 | 400 | 4 | PASS |
| 15 — A edita personagem | 200 | 200 | 3 | PASS |
| 16 — B cria seu próprio personagem | 201 | 201 | 3 | PASS |
| 17 — A continua isolado de B | 200 | 200 | 3 | PASS |
| 18 — B confirmação incorreta | 400 | 400 | 3 | PASS |
| 19 — A exclui personagem | 204 | 204 | 3 | PASS |
| 20 — A personagem ausente | 404 | 404 | 3 | PASS |
| 21 — B permanece intacto | 200 | 200 | 3 | PASS |
| 22 — B exclui conta descartável | 204 | 204 | 3 | PASS |

## Limites

Não comprova cobertura integral de RLS, cascade direto no banco após DELETE conta, todos os erros OpenAPI, ambiente hospedado ou segurança global. A execução foi Newman, não o Runner Desktop. Avisos de dependências obsoletas do Newman e de scripts do npm registrados; sem falhas na execução. AF-03 ainda deverá avaliar versões, reprodutibilidade e integração.
