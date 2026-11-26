# Adventure Files — AF-02 | pacote de revisão

Repositório exclusivo: `AlexandroLeao/rpg-character-creator`. Jira AF-5 / GitHub #54.

- Coleção extraída sem alteração funcional do script executado em 26/11/2026 (22 requisições). A descrição interna histórica ainda diz "Not executed" porque preserva o artefato exato; o relatório de evidência registra a execução posterior.
- Ambiente de exemplo com 11 valores vazios. Nunca preencher valores compartilhados com credenciais reais.
- Scripts históricos de smoke e coleção: executar apenas em Cloud Shell descartável, sem containers ativos, com portas livres e espaço suficiente. O script clona `main` e interrompe se o HEAD for diferente de `d1167db`; não é um runner genérico para futuros commits. A AF-03 deverá eliminar essa restrição de baseline de forma controlada.
- Nenhum arquivo de configuração de produção, chave, JWT, senha de conta real ou status do Supabase é incluído.
- Newman utilizado apenas como executor da coleção AF-02. Não representa conclusão da AF-03.

## Versionamento proposto

Destino: `docs/qa/af02/` em branch de revisão dedicada, sem mudanças na API, banco, workflows ou hospedagem. Não realizar push/PR antes de revisar efeitos de preview na Vercel e aceitar a publicação.

## Reproduzir a evidência histórica

No ambiente descrito, executar `bash AF02_CloudShell_Collection.sh`. O script baixa binários verificados por checksum, prepara o laboratório e limpa os arquivos temporários. Não usar dados existentes, não abrir portas públicas e não rodar limpeza global do Docker.
