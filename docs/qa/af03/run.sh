#!/usr/bin/env bash
# Adventure Files AF-03 Postman CLI candidate: disposable local laboratory; no hosted writes or CI.
set -Eeuo pipefail
umask 077
bundle=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
EXPECTED=${1:-}
[[ $# == 1 && $EXPECTED =~ ^[0-9a-f]{40}$ ]] || { echo 'Uso: bash run.sh SHA_COMPLETO_REVISADO'; exit 2; }

(cd "$bundle"; sha256sum -c collection.sha256)
export AF03_COMMIT="$EXPECTED"
export AF03_REPORT_DIR
AF03_REPORT_DIR=$(mktemp -d "$PWD/af03-results.XXXXXXXX")
REPO=https://github.com/AlexandroLeao/rpg-character-creator.git
work=$(mktemp -d /tmp/adventure-files-af03-lab.XXXXXXXX)
project="af03-qa-$(basename "$work" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9' | tail -c 9)"
stack_attempted=0
cleanup_state=not-started
stage=preflight
cleanup() {
  rc=$?; trap - EXIT; set +e
  if [[ $stack_attempted == 1 ]]; then
    cleanup_state=confirmed
    echo '=== Encerrando apenas o Supabase descartavel desta execucao ==='
    (cd "$work/repo"; if supabase stop --help 2>/dev/null | grep -q -- '--no-backup'; then timeout 120 supabase stop --no-backup > "$work/stop.log" 2>&1; else timeout 120 supabase stop > "$work/stop.log" 2>&1; fi)
    if [[ $? != 0 ]] || [[ -n $(docker ps -q) ]]; then echo "AVISO: cleanup do stack nao confirmado; ID local: $project. Nao use prune ou stop --all."; cleanup_state=failed; rc=1; fi
  fi
  if [[ $rc != 0 ]]; then echo "AF03 INTERROMPIDO/REPROVADO | etapa=$stage | codigo=$rc"; docker ps --format 'table {{.Names}}\t{{.Status}}' 2>/dev/null || true; df -h / /tmp; fi
  printf 'exit_code=%s\nstack_attempted=%s\ncleanup=%s\n' "$rc" "$stack_attempted" "$cleanup_state" > "$AF03_REPORT_DIR/run-status.txt"
  echo "Relatorio: $AF03_REPORT_DIR"
  rm -rf -- "$work"
  echo 'Arquivos temporarios removidos; imagens Docker podem permanecer em cache.'
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
export npm_config_cache="$work/npm-cache" npm_config_userconfig=/dev/null CI=true
# No tokens, remote project credentials, or proxies inherited into this isolated run.
unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_URL SUPABASE_PUBLISHABLE_KEY SUPABASE_SECRET_KEY SUPABASE_SERVICE_ROLE_KEY SUPABASE_ANON_KEY POSTMAN_API_KEY POSTMAN_ACCESS_TOKEN POSTMAN_TOKEN HTTP_PROXY HTTPS_PROXY ALL_PROXY http_proxy https_proxy all_proxy NODE_OPTIONS NODE_USE_ENV_PROXY SUPABASE_SERVICES_HOSTNAME SUPABASE_HOME DOCKER_HOST DOCKER_CONTEXT
export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost
cd "$work"
echo '=== AF03 | preflight (somente leitura) ==='
docker info --format 'Docker engine: {{.ServerVersion}}'
docker system df
df -h / /tmp
[[ -z $(docker ps -q) ]] || { echo 'Ha containers ativos; interrompido para nao interferir.'; exit 2; }
[[ $(df -Pk /tmp | awk 'NR==2 {print $4}') -ge 7340032 ]] || { echo 'Menos de 7 GiB livres antes do download; interrompido.'; exit 2; }
if command -v ss >/dev/null; then
  if ss -ltnH | awk '{print $4}' | grep -Eq ':(3000|5432[1-9]|54330)$'; then echo 'Portas de laboratorio ocupadas; interrompido.'; exit 2; fi
fi
case "$(uname -m)" in x86_64) nodearch=x64; sbarch=amd64;; aarch64|arm64) nodearch=arm64; sbarch=arm64;; *) echo 'Arquitetura nao suportada'; exit 2;; esac
stage=node24
echo '=== Node 24.22.3 temporario, checksum oficial ==='
nodefile="node-v24.22.3-linux-$nodearch.tar.xz"; dist=https://nodejs.org/dist/v24.22.3
curl -fsSL --retry 2 "$dist/SHASUMS256.txt" -o node-checksums.txt
awk -v f="$nodefile" '$2==f {print $1 "  " $2}' node-checksums.txt > node.sha256
[[ $(wc -l < node.sha256) == 1 ]]
curl -fsSL --retry 2 "$dist/$nodefile" -o "$nodefile"
sha256sum -c node.sha256; tar -xJf "$nodefile"; rm "$nodefile"
export PATH="$work/${nodefile%.tar.xz}/bin:$work/bin:$PATH"; hash -r
[[ $(node --version) == v24.22.3 ]]; node --version; npm --version
stage=cli_lock_and_audit
# Resolve only the official pinned npm wrapper and optional platform package, without lifecycle scripts.
mkdir "$work/tools" "$work/cli-home"
cp "$bundle/package.json" "$work/tools/"
if [[ -f "$bundle/package-lock.json" ]]; then
  cp "$bundle/package-lock.json" "$work/tools/"
else
(cd "$work/tools"; npm install --package-lock-only --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org) > "$work/cli-lock.log" 2>&1 || { echo 'Falha na resolucao do lockfile CLI.'; exit 2; }
fi
node "$bundle/check-lock.cjs" "$work/tools/package-lock.json" || exit 2
cp "$work/tools/package-lock.json" "$AF03_REPORT_DIR/cli-package-lock.json"
audit_rc=0
(cd "$work/tools"; npm audit --package-lock-only --ignore-scripts --json --audit-level=info --registry=https://registry.npmjs.org) > "$work/audit.json" 2> "$work/audit.err" || audit_rc=$?
node "$bundle/audit-gate.cjs" "$work/audit.json" > "$AF03_REPORT_DIR/audit-summary.json" || { cat "$AF03_REPORT_DIR/audit-summary.json"; echo 'Auditoria CLI reprovada ou indisponivel; interrompido.'; exit 2; }
[[ $audit_rc == 0 ]] || { echo 'Auditoria npm nao concluida; interrompido.'; exit 2; }
cat "$AF03_REPORT_DIR/audit-summary.json"
stage=cli_install
npm ci --prefix "$work/tools" --ignore-scripts --include=optional --no-audit --no-fund --registry=https://registry.npmjs.org > "$work/cli-install.log" 2>&1 || { echo 'Instalacao CLI falhou; nao autorize scripts automaticamente.'; exit 2; }
export AF03_CLI="$work/tools/node_modules/.bin/postman" AF03_CLI_HOME="$work/cli-home"
[[ -x "$AF03_CLI" ]] || { echo 'Launcher CLI ausente.'; exit 2; }
export PATH="$work/tools/node_modules/.bin:$PATH"
[[ $(env -i PATH="$PATH" HOME="$AF03_CLI_HOME" XDG_CONFIG_HOME="$AF03_CLI_HOME/config" XDG_CACHE_HOME="$AF03_CLI_HOME/cache" CI=true NO_PROXY=127.0.0.1,localhost "$AF03_CLI" -v 2> "$work/cli-version.err") == 1.94.0 ]] || { echo 'CLI indisponivel ou versao diferente de 1.94.0.'; exit 2; }
echo 'POSTMAN_CLI_VERSION=1.94.0'
stage=cli_probe
env -i PATH="$PATH" HOME="$AF03_CLI_HOME" XDG_CONFIG_HOME="$AF03_CLI_HOME/config" XDG_CACHE_HOME="$AF03_CLI_HOME/cache" XDG_DATA_HOME="$AF03_CLI_HOME/data" CI=true NO_PROXY=127.0.0.1,localhost node "$bundle/AF03_PostmanCLI_ReportProbe.cjs" | tee "$AF03_REPORT_DIR/probe.txt"
stage=checkout
git init -q repo
git -C repo remote add origin "$REPO"
git -C repo fetch --depth 1 origin "$EXPECTED"
git -C repo checkout --detach FETCH_HEAD
[[ $(git -C repo rev-parse HEAD) == "$EXPECTED" ]] || { echo 'HEAD mudou; interrompido para revisao.'; exit 2; }
echo "BASELINE=$EXPECTED"
# Only the disposable checkout receives this unique local project ID.
[[ $(cat repo/supabase/config.toml | grep '^project_id =') == 'project_id = "rpg-character-creator"' ]]
sed -i "s/^project_id = .*/project_id = \"$project\"/" repo/supabase/config.toml
stage=dependencies
npm ci --prefix repo/api --no-audit --no-fund
npm run build --prefix repo/api
stage=supabase_cli
echo '=== Supabase CLI 2.122.0 temporario, checksum oficial ==='
sbfile="supabase_2.122.0_linux_$sbarch.tar.gz"; sbbase=https://github.com/supabase/cli/releases/download/v2.122.0
mkdir "$work/bin"
curl -fsSL --retry 2 "$sbbase/checksums.txt" -o sb-checksums.txt
awk -v f="$sbfile" '$2==f {print $1 "  " $2}' sb-checksums.txt > sb.sha256
[[ $(wc -l < sb.sha256) == 1 ]]
curl -fsSL --retry 2 "$sbbase/$sbfile" -o "$sbfile"
sha256sum -c sb.sha256; tar -xzf "$sbfile" -C "$work/bin" supabase; rm "$sbfile"
supabase --version
stage=supabase_start
cd "$work/repo"
# Required: PostgreSQL, Auth, PostgREST, Kong. Optional services omitted to save disk.
# No login/link, no hosted config, no public port forwarding.
stack_attempted=1
echo "=== Iniciando stack descartavel $project (sem Studio/Realtime/Edge) ==="
if ! timeout 1200 supabase start -x studio,imgproxy,realtime,edge-runtime,vector,postgres-meta,mailpit > "$work/start.log" 2>&1; then
  echo 'Falha/timeout ao iniciar Supabase. Diagnostico filtrado (sem chaves):'
  grep -Ei 'no space left on device|unknown flag|invalid container|not enough disk|failed to pull|context deadline exceeded|address already in use' "$work/start.log" | cut -c1-180 | tail -8 || true
  exit 3
fi
stage=local_status
supabase status -o env > "$work/status.env" 2> "$work/status.err"
echo 'Supabase local iniciado; credenciais nao exibidas.'
cd "$work"
stage=collection_run
cp "$bundle/collection.json" "$work/collection.json"
cp "$bundle/run.cjs" "$bundle/evaluate.cjs" "$work/"
node --check "$work/run.cjs"
node "$work/run.cjs"
echo 'AF03 RUN CONCLUIDO; encerrando laboratorio.'
