#!/usr/bin/env bash
# AF-04: disposable Linux only; never run against hosted services.
set -Eeuo pipefail
umask 077
bundle=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
EXPECTED=d1167db0551160bdb1d29d6bb5500025e04df0fc
[[ $# == 1 && "$1" == "$EXPECTED" ]] || { echo 'Usage: bash run.sh d1167db0551160bdb1d29d6bb5500025e04df0fc'; exit 2; }
(cd "$bundle"; sha256sum -c SHA256SUMS.txt)
REPORT=$(mktemp -d "$PWD/af04-results.XXXXXXXX")
REPO=https://github.com/AlexandroLeao/rpg-character-creator.git
work=$(mktemp -d /tmp/adventure-files-af04-lab.XXXXXXXX)
project="af04-qa-$(basename "$work" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9' | tail -c 9)"
stack_attempted=0; cleanup_state=not-started; stage=preflight
cleanup() {
 rc=$?; trap - EXIT; set +e
 if [[ $stack_attempted == 1 ]]; then
   cleanup_state=confirmed
   (cd "$work/repo"; timeout 120 supabase stop --no-backup > "$work/stop.log" 2>&1)
   if [[ $? != 0 ]] || [[ -n $(docker ps -q) ]]; then cleanup_state=failed; rc=1; echo "Cleanup not confirmed; local project=$project. Do not use global prune or stop --all."; fi
 fi
 printf 'exit_code=%s\nstack_attempted=%s\ncleanup=%s\n' "$rc" "$stack_attempted" "$cleanup_state" > "$REPORT/run-status.txt"
 if [[ $rc != 0 ]]; then echo "AF04 BLOCKED | stage=$stage | exit=$rc"; fi
 echo "Report: $REPORT"
 rm -rf -- "$work"
 echo 'Temporary files removed; Docker images may remain cached.'
 exit "$rc"
}
trap cleanup EXIT; trap 'exit 130' INT; trap 'exit 143' TERM
export npm_config_cache="$work/npm-cache" npm_config_userconfig=/dev/null CI=true
unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_URL SUPABASE_PUBLISHABLE_KEY SUPABASE_SECRET_KEY SUPABASE_SERVICE_ROLE_KEY SUPABASE_ANON_KEY VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY VITE_AUTH_REDIRECT_ORIGIN VITE_TURNSTILE_SITE_KEY E2E_LOCAL_ADMIN_KEY E2E_LOCAL_SUPABASE_URL AF04_DISPOSABLE HTTP_PROXY HTTPS_PROXY ALL_PROXY http_proxy https_proxy all_proxy NODE_OPTIONS NODE_USE_ENV_PROXY SUPABASE_SERVICES_HOSTNAME SUPABASE_HOME DOCKER_HOST DOCKER_CONTEXT PLAYWRIGHT_DOWNLOAD_HOST PLAYWRIGHT_CHROMIUM_DOWNLOAD_HOST NODE_TLS_REJECT_UNAUTHORIZED
export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost CUCUMBER_PUBLISH_ENABLED=false FORCE_COLOR=0
cd "$work"
echo '=== AF04 | read-only preflight ==='
docker info --format 'Docker engine: {{.ServerVersion}}'
docker system df; df -h / /tmp
[[ -z $(docker ps -q) ]] || { echo 'Active containers detected; stop without interfering.'; exit 2; }
[[ $(df -Pk /tmp | awk 'NR==2 {print $4}') -ge 7340032 ]] || { echo 'Less than 7 GiB free; stop.'; exit 2; }
command -v ss >/dev/null || { echo 'Port inspection unavailable.'; exit 2; }
if ss -ltnH | awk '{print $4}' | grep -Eq ':(3000|5173|5432[1-9]|54330)$'; then echo 'Laboratory ports occupied; stop.'; exit 2; fi
case "$(uname -m)" in x86_64) nodearch=x64; sbarch=amd64;; aarch64|arm64) nodearch=arm64; sbarch=arm64;; *) echo 'Unsupported architecture'; exit 2;; esac
stage=node24
echo '=== Node 24.22.3 temporary, official checksum ==='
nodefile="node-v24.22.3-linux-$nodearch.tar.xz"; dist=https://nodejs.org/dist/v24.22.3
curl -fsSL --retry 2 "$dist/SHASUMS256.txt" -o node-checksums.txt
awk -v f="$nodefile" '$2==f {print $1 "  " $2}' node-checksums.txt > node.sha256
[[ $(wc -l < node.sha256) == 1 ]]
curl -fsSL --retry 2 "$dist/$nodefile" -o "$nodefile"
sha256sum -c node.sha256; tar -xJf "$nodefile"; rm "$nodefile"
export PATH="$work/${nodefile%.tar.xz}/bin:$work/bin:$PATH"; hash -r
[[ $(node --version) == v24.22.3 ]]; node --version; npm --version
stage=bdd_dependency_gate
mkdir "$work/bdd" "$work/lab-home"
cp -a "$bundle/." "$work/bdd/"
cd "$work/bdd"
audit_rc=0
npm audit --package-lock-only --ignore-scripts --json --registry=https://registry.npmjs.org > "$work/audit.json" 2> "$work/audit.err" || audit_rc=$?
node dependency-gate.cjs package-lock.json "$work/audit.json" | tee "$REPORT/audit-summary.json"
[[ $audit_rc == 0 ]]
cp package-lock.json "$REPORT/package-lock.json"
npm ci --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org
node --test dependency-gate.test.cjs evaluate.test.cjs diagnostics.test.cjs
[[ $(node node_modules/@cucumber/cucumber/bin/cucumber.js --version) == 13.3.0 ]]
export PLAYWRIGHT_BROWSERS_PATH="$work/browsers"
stage=linux_dry_run
rc=0
node node_modules/@cucumber/cucumber/bin/cucumber.js --dry-run --format summary --format "message:$work/dry.ndjson" || rc=$?
node evaluate.cjs "$work/dry.ndjson" dry "$rc" "$REPORT/dry-run.json"
rm -f "$work/dry.ndjson"
stage=browser_preflight
node node_modules/playwright/cli.js install chromium --only-shell
HOME="$work/lab-home" node --input-type=module -e 'import { chromium } from "@playwright/test"; const b=await chromium.launch({headless:true}); try{const p=await b.newPage(); await p.goto("about:blank"); console.log("Chromium headless preflight passed") }finally{await b.close()}'
cd "$work"
stage=checkout
git init -q repo
git -C repo remote add origin "$REPO"
git -C repo fetch --depth 1 origin "$EXPECTED"
git -C repo checkout --detach FETCH_HEAD
[[ $(git -C repo rev-parse HEAD) == "$EXPECTED" ]] || { echo 'Baseline mismatch; review required.'; exit 2; }
echo "BASELINE=$EXPECTED"
# Only the disposable checkout receives this unique local project ID.
[[ $(cat repo/supabase/config.toml | grep '^project_id =') == 'project_id = "rpg-character-creator"' ]]
sed -i "s/^project_id = .*/project_id = \"$project\"/" repo/supabase/config.toml
stage=application_dependencies
# Baseline lockfiles only, no new lifecycle-script permissions.
npm ci --prefix repo/api --ignore-scripts --no-audit --no-fund
npm ci --prefix repo/web --ignore-scripts --no-audit --no-fund
npm run build --prefix repo/api
stage=supabase_cli
echo '=== Supabase CLI 2.122.0 temporary, official checksum ==='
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
echo "=== Starting disposable stack $project (without Studio/Realtime/Edge) ==="
if ! timeout 1200 supabase start -x studio,imgproxy,realtime,edge-runtime,vector,postgres-meta,mailpit > "$work/start.log" 2>&1; then
  echo 'Supabase start failed or timed out. Filtered diagnostics (no keys):'
  grep -Ei 'no space left on device|unknown flag|invalid container|not enough disk|failed to pull|context deadline exceeded|address already in use' "$work/start.log" | cut -c1-180 | tail -8 || true
  exit 3
fi
stage=local_status
supabase status -o env > "$work/status.env" 2> "$work/status.err"
echo 'Disposable Supabase started; credentials not displayed.'
stage=real_bdd
cd "$work/bdd"
AF04_DISPOSABLE=YES_DISPOSABLE_ONLY HOME="$work/lab-home" node run-local.mjs "$work/repo" "$work/bdd" "$work/status.env" "$REPORT"
echo 'AF04 run completed; shutting down disposable laboratory.'
