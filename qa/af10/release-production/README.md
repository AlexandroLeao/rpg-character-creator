# AF-10 — publicação: preparação, NÃO mesclar/deployar ainda

Baseline público: `d1167db0551160bdb1d29d6bb5500025e04df0fc`.
QA aprovado: `b895037e1497d05af2d191a80da958ec4e59b533`, 34/34 testes, 4/4 suítes, deploy READY `dpl_4Sie7FA6Z83j7k7Md5pP6AFYXnW8`. Proprietário aprovou recuperação via link, cadastros, logins e interface; não repetir esses testes no QA. Versão QA congelada.

Esta branch prepara o proxy para o backend original e evita implantação automática da própria branch. Não é um candidato autorizável para merge: o runtime e os termos ainda são explicitamente review-only. Não usar flags/segredos de QA na produção. Nenhuma alteração no serviço público.

## Sequência mínima de publicação (stop/go)

1. Executar `preflight.sql` no Supabase original `sehadzbpkqtycalemjrg` (somente leitura), confirmar RLS de personagens, políticas por proprietário, órfãos zero, inventário de origem e ausência de objetos AF10 inesperados. Produção reportou timeout em consultas anteriores; exigir acesso restaurado e backup recuperável antes de migrar. Não copiar banco nem recibos QA.
2. Oficializar a versão dos avisos PT/EN (conteúdo em ReleaseSignupTerms.tsx) e vigência; sincronizar a mesma versão em cliente, backend e seis SQL. Não reutilizar identificador candidato. Preparar runtime de produção explícito com os mesmos guards e testes, sem usar flags de revisão como atalho; preservar entrada normal enquanto desativado. Aplicar a sequência SQL revisada como transação, com timeout de lock e validação da origem legada; não usar os arquivos de revisão diretamente.
3. Confirmar SMTP existente, template por link, redirects canônicos, Google OAuth app/consentimento e hostname Siteverify do ambiente original. Usar as credenciais próprias do ambiente, nunca copiar ou publicar segredos. Botão Google público deve seguir branding oficial; não alterar o restante da interface. Origem candidata canônica: https://adventure-files-staging.vercel.app; confirmar com URL Configuration e Google antes de ativar. Backend original: https://adventure-files-api-staging.onrender.com. Manter R$0 adicional.
4. Somente após autorização de produção e itens acima: implantar backend e verificar saúde/capacidade, publicar frontend no projeto original com configuração correta, ativar Google após proteção de admissão. Confirmar no público login legado e fluxo Google, recovery e exclusão de uma conta de teste; não migrar usuários QA. Sem exposição de códigos/tokens nos logs.
5. Se falhar: interromper novos inícios OAuth, manter reconciliação e gate de admissão, preservar contas, personagens, recibos e sessões; rollback do frontend/backend ao baseline apenas com plano compatível com contas Google já admitidas. Nunca remover a política restritiva ou apagar tabelas para “desfazer” o release. A Vercel original tem deploy READY baseline `dpl_E29QcGHkzvNPUc9YSvSVrGxt2Qun`; verificar alias no momento da mudança. Não fechar AF-10 antes de confirmação de produção.

Fora do escopo: alterações estéticas adicionais, recursos novos, atualização indiscriminada de dependências de desenvolvimento (9 moderadas, runtime web/API 0 reportadas). 
