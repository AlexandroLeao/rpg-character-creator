# AF-03 — executor Postman CLI 1.94.0 e evidências (26/11/2026)

Entrega técnica revisada, ainda sem publicação remota. Baseline `d1167db0551160bdb1d29d6bb5500025e04df0fc`. Coleção AF-02 inalterada. Jira AF-6 / GitHub #55.

## Resultado observado

- Windows: Node 24.22.2 e Postman CLI 1.94.0; preflight 3/3 e probe 3/3, com HTTP simulado local.
- Cloud Shell: Docker 29.9.3, Node 24.22.3, npm 11.19.1, Supabase CLI 2.122.0 (checksums oficiais do Node e Supabase conferidos no terminal). Probe Linux 3/3.
- Express compilado, Supabase Auth/PostgreSQL descartáveis; duas contas fictícias. Coleção real: 22/22 respostas, 65/65 asserções, zero falhas, zero ignoradas. Exit 0. Cleanup confirmado e `docker ps`/`jobs -l` sem entradas no terminal informado.
- Newman 6.2.1 e 6.2.3: 19 entradas npm em cada (1 crítica, 12 altas, 6 moderadas); bloqueados como novos executores. A AF-02 histórica continua válida no escopo dos testes realizados.
- Postman CLI: 6 pacotes npm fixados (wrapper e cinco binários opcionais por plataforma), auditoria npm 0 no dia do teste. Não equivale a auditoria interna do binário nem prova ausência de telemetria. `--report-events=false` e home temporário reduzem exposição; nenhuma garantia de isolamento de rede total.

## Reproduzir (somente mediante necessidade e revisão do custo)

O executor foi mantido byte a byte igual ao testado; `package-lock.json` é a cópia exata do lockfile gerado durante a execução aprovada. O caminho de reutilização do lockfile já existia em `run.sh`, mas ainda não foi executado novamente no laboratório. Não é necessária uma nova execução para preservar a evidência anterior.

```bash
bash run.sh d1167db0551160bdb1d29d6bb5500025e04df0fc
```

Somente Linux descartável com Docker, pelo menos 7 GiB livres em /tmp, portas locais livres e sem containers ativos. Sem Web Preview, login Postman, projeto Supabase vinculado ou credenciais hospedadas. O runner verifica coleção e SHA, resolve ou reutiliza o lockfile, exige auditoria npm sem ocorrências, instala CLI sem lifecycle scripts e valida sua versão. Falhas de auditoria, de rede, de contagem ou de limpeza impedem aceite. Não contorne bloqueios. Não use `docker prune` nem `supabase stop --all`. Relatórios brutos e credenciais fictícias são temporários; compartilhe somente saídas sanitizadas.

Testes offline: `node --test audit-gate.test.cjs evaluate.test.cjs`; `node check-lock.cjs package-lock.json`; `sha256sum -c collection.sha256`; `bash -n run.sh`. `evidence/` contém os cinco arquivos recebidos, sem alteração. `SHA256SUMS.txt` registra integridade do pacote. A data da auditoria não garante a mesma situação em execuções futuras.

## CI e publicação

Nenhum workflow novo foi instalado ou disparado. Integração manual futura deve ser revisada e aprovada antes de criar workflow, usar apenas `workflow_dispatch`, confirmar orçamento e disponibilidade de Docker, utilizar SHA explícito e preservar somente relatórios sanitizados. Não ligar gatilhos push/PR nem usar runner pago. Publicação em branch remota e merge na main dependem de autorização e avaliação de gatilhos Vercel/GitHub Actions. AF-03 continua aberta para versionamento remoto e aceite administrativo; AF-04 não iniciada.
