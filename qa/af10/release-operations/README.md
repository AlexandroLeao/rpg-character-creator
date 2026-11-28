# AF-10 — Operação do candidato de revisão (não publicado)

## Escopo e controles

A montagem local aprovada conserva a API padrão sem OAuth. Os controles de revisão não constituem autorização para publicar ou aplicar migrações hospedadas. Antes de qualquer teste hospedado, verificar isoladamente domínio, projeto Supabase, conta Google descartável, widget Turnstile dedicado, acesso restrito ao operador, orçamento R$ 0 adicional e rollback. Nunca reutilizar as credenciais de produção para revisão. Os recibos `af10-release-review-v1` não são aceites oficiais.

## Retentativa do navegador

- A intenção local válida permanece exclusiva; a expirada é descartada sem reutilizar código, tokens ou estado PKCE. Uma intenção malformada é descartada e a tentativa corrente falha fechada.
- O início requer Web Locks em contexto seguro. Abas concorrentes da mesma origem usam uma única trava não enfileirada. Navegadores sem suporte recusam iniciar a revisão; não enfraquecer a guarda para contornar a limitação.
- A trava é uma proteção para navegadores cooperantes, não um controle de identidade ou limite contra clientes HTTP maliciosos. O cookie de transação, a reserva no banco e o limite compartilhado continuam soberanos. Após uma falha de navegação, o cookie/reserva pode permanecer até o próprio vencimento e limpeza.

## Monitoramento da limpeza

O servidor de revisão registra somente totais de limpeza, quarentena e erro. Uma mensagem `[oauth-review] sweep` com `quarantined` ou `errors` maior que zero demanda investigação. As contagens são ocorrências por lote, não usuários ou transações distintas. A ausência de mensagens não comprova ausência de problemas: verificar saúde do processo e o banco. Não registrar payload, PKCE, JWT, tokens, e-mail, IDs, URLs completas ou segredos.

Consulta **somente leitura** para operador autorizado, no banco descartável de revisão que recebeu as seis migrações; não executar no projeto hospedado sem autorização. Não exponha esta consulta em endpoint público.

```sql
select phase, cleanup_from, count(*) as total,
       count(*) filter (where expires_at <= clock_timestamp()) as expirados,
       count(*) filter (where lease_until <= clock_timestamp()) as lease_expirada
from public.af10_release_flows
group by phase, cleanup_from
order by phase, cleanup_from;
```

A capacidade é 32 linhas. Acúmulo de quarentena pode esgotá-la. Em caso de repetição de falha: suspender novas iniciações pelo processo de revisão (sem publicar alterações), preservar evidências agregadas, verificar disponibilidade do Auth e revogação Google, chave de criptografia e leases. Nunca repetir a troca OAuth após estado incerto. Não excluir linhas para simplesmente recuperar capacidade. A limpeza de sessão conhecida cujo token expirou ainda pode falhar; a recuperação exata por sessão e a resolução manual auditável de trocas incertas são bloqueios de lançamento, não implementadas por este pacote. Não rotacionar chave de criptografia com transações pendentes sem procedimento de migração verificado. Não revogar todas as sessões de outro usuário para liberar uma transação.

## Gates restantes

Teste real do candidato novo com origem Google capturada pelo trigger, recuperação e exclusão por senha (mesmo UUID, cascata e preservação de outro usuário), renovação e expiração de admissão, prova de proxy/HTTPS e cookie em navegador real, proteção de acesso à revisão, resolução operacional de quarentenas, revisão do aviso Siteverify original, identidade visual Google e termos finais PT/EN. Revisar o limite global diante de abuso: o orçamento pode ser consumido por requisições válidas sintaticamente antes do CAPTCHA; Web Locks não elimina esse risco. Rollback precisa preservar o bloqueio das sessões não admitidas, sem permitir que a desativação do botão seja o único controle.

Sem autorização de publicação, manter `AF10_RELEASE_REVIEW_ONLY` e `VITE_AF10_RELEASE_REVIEW` desativados em todos os ambientes hospedados; nenhum deploy, push ou migração automática.
