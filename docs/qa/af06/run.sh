#!/usr/bin/env bash
# AF-06: disposable Linux only; never run against hosted services.
set -Eeuo pipefail
umask 077
bundle=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
EXPECTED=d1167db0551160bdb1d29d6bb5500025e04df0fc
[[ $# == 1 && "$1" == "$EXPECTED" ]] || { echo 'Usage: bash run.sh d1167db0551160bdb1d29d6bb5500025e04df0fc'; exit 2; }
(cd "$bundle"; sha256sum -c SHA256SUMS.txt)
REPORT=$(mktemp -d "$PWD/af06-results.XXXXXXXX")
REPO=https://github.com/AlexandroLeao/rpg-character-creator.git
work=$(mktemp -d /tmp/adventure-files-af06-lab.XXXXXXXX)
project="af06-qa-$(basename "$work" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9' | tail -c 9)"
stack_attempted=0; cleanup_state=not-started; stage=preflight
cleanup() {
 rc=$?; trap - EXIT; set +e
 if [[ $stack_attempted == 1 ]]; then
   cleanup_state=confirmed
   (cd "$work/repo"; timeout 120 supabase stop --no-backup > "$work/stop.log" 2>&1)
   stop_rc=$?; remaining=$(docker ps -aq); inventory_rc=$?
   if [[ $stop_rc != 0 || $inventory_rc != 0 || -n $remaining ]]; then cleanup_state=failed; rc=1; echo "Cleanup not confirmed; local project=$project. Do not use global prune or stop --all."; fi
 fi
 printf 'exit_code=%s\nstack_attempted=%s\ncleanup=%s\n' "$rc" "$stack_attempted" "$cleanup_state" > "$REPORT/run-status.txt"
 if [[ $rc != 0 ]]; then echo "AF06 BLOCKED | stage=$stage | exit=$rc"; fi
 echo "Report: $REPORT"
 rm -rf -- "$work"
 echo 'Temporary files removed; Docker images may remain cached.'
 exit "$rc"
}
trap cleanup EXIT; trap 'exit 130' INT; trap 'exit 143' TERM
export npm_config_cache="$work/npm-cache" npm_config_userconfig=/dev/null CI=true
unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_URL SUPABASE_PUBLISHABLE_KEY SUPABASE_SECRET_KEY SUPABASE_SERVICE_ROLE_KEY SUPABASE_ANON_KEY VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY VITE_AUTH_REDIRECT_ORIGIN VITE_TURNSTILE_SITE_KEY E2E_LOCAL_ADMIN_KEY E2E_LOCAL_SUPABASE_URL AF06_DISPOSABLE HTTP_PROXY HTTPS_PROXY ALL_PROXY http_proxy https_proxy all_proxy NODE_OPTIONS NODE_USE_ENV_PROXY SUPABASE_SERVICES_HOSTNAME SUPABASE_HOME DOCKER_HOST DOCKER_CONTEXT PLAYWRIGHT_DOWNLOAD_HOST PLAYWRIGHT_CHROMIUM_DOWNLOAD_HOST PLAYWRIGHT_FIREFOX_DOWNLOAD_HOST PLAYWRIGHT_WEBKIT_DOWNLOAD_HOST PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS NODE_TLS_REJECT_UNAUTHORIZED CYPRESS_INSTALL_BINARY CYPRESS_RUN_BINARY CYPRESS_DOWNLOAD_MIRROR CYPRESS_DOWNLOAD_PATH_TEMPLATE CYPRESS_RECORD_KEY CYPRESS_CACHE_FOLDER CYPRESS_VERIFY_TIMEOUT AF06_LOCAL_ADMIN_KEY AF06_LOCAL_AUTH
export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost FORCE_COLOR=0
cd "$work"
echo '=== AF06 | read-only preflight ==='
docker info --format 'Docker engine: {{.ServerVersion}}'
docker system df; df -h / /tmp
existing=$(docker ps -aq)
[[ -z $existing ]] || { echo 'Existing containers detected; stop without interfering.'; exit 2; }
[[ $(df -Pk /tmp | awk 'NR==2 {print $4}') -ge 7340032 ]] || { echo 'Less than 7 GiB free; stop.'; exit 2; }
command -v ss >/dev/null || { echo 'Port inspection unavailable.'; exit 2; }
if ss -ltnH | awk '{print $4}' | grep -Eq ':(3000|5173|5432[1-9]|54330|18706)$'; then echo 'Laboratory ports occupied; stop.'; exit 2; fi
[[ $(uname -m) == x86_64 ]] || exit 2
nodearch=x64; sbarch=amd64
for p in libgtk-3-0t64 libgbm-dev libnotify-dev libnss3 libxss1 libasound2t64 libxtst6 xauth xvfb; do
 [[ $(dpkg-query -W -f='${Status}' "$p" 2>/dev/null || true) == 'install ok installed' ]] || { echo "Missing prerequisite: $p"; exit 2; }
done
command -v Xvfb >/dev/null; command -v xauth >/dev/null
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
stage=checkout
mkdir "$work/lab-home"
git init -q repo
git -C repo remote add origin "$REPO"
git -C repo fetch --depth 1 origin "$EXPECTED"
git -C repo checkout --detach FETCH_HEAD
[[ $(git -C repo rev-parse HEAD) == "$EXPECTED" ]]
echo "BASELINE=$EXPECTED"
stage=cypress_dependency_gate
mkdir "$work/cypress-project" "$work/cypress-home" "$work/cypress-tmp"
cp "$bundle/"{package.json,package-lock.json,audit-gate.cjs,audit-gate.test.cjs,cypress.config.cjs,probe.cjs,application.config.cjs,evaluate.cjs,evaluate.test.cjs,run-suite.cjs,diagnostics.cjs,diagnostics.test.cjs} "$work/cypress-project/"
cp -r "$bundle/"{evidence,cypress} "$work/cypress-project/"
cd "$work/cypress-project"
cleanenv=(env -i PATH="$PATH" HOME="$work/cypress-home" TMPDIR="$work/cypress-tmp" CI=true LC_ALL=C.UTF-8 npm_config_userconfig=/dev/null npm_config_cache="$work/npm-cache" CYPRESS_CACHE_FOLDER="$work/cypress-cache" CYPRESS_DISABLE_GUEST_TELEMETRY=1 CYPRESS_CRASH_REPORTS=0 NO_PROXY=127.0.0.1,localhost AF06_DISPOSABLE=YES_SYNTHETIC_ONLY)
"${cleanenv[@]}" node --test audit-gate.test.cjs evaluate.test.cjs diagnostics.test.cjs
audit_rc=0
"${cleanenv[@]}" npm audit --package-lock-only --ignore-scripts --json --registry=https://registry.npmjs.org > "$work/audit.json" || audit_rc=$?
"${cleanenv[@]}" node audit-gate.cjs package-lock.json "$work/audit.json" | tee "$REPORT/audit-summary.json"
[[ $audit_rc == 0 ]]
cp package-lock.json "$REPORT/package-lock.json"
"${cleanenv[@]}" npm ci --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org
"${cleanenv[@]}" node audit-gate.cjs package-lock.json "$work/audit.json" >/dev/null
stage=binary_install
"${cleanenv[@]}" timeout 600 node node_modules/cypress/bin/cypress install
"${cleanenv[@]}" timeout 120 node node_modules/cypress/bin/cypress verify
"${cleanenv[@]}" node node_modules/cypress/bin/cypress version | tee "$REPORT/versions.txt"
[[ $("${cleanenv[@]}" node node_modules/cypress/bin/cypress version --component package) == 16.3.0 ]]
[[ $("${cleanenv[@]}" node node_modules/cypress/bin/cypress version --component binary) == 16.3.0 ]]
stage=synthetic_probe
"${cleanenv[@]}" timeout 180 node probe.cjs "$REPORT/probe.json"
cd "$work"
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
[[ $(df -Pk /tmp | awk 'NR==2 {print $4}') -ge 6291456 ]] || { echo 'Less than 6 GiB free after setup; stop before stack.'; exit 2; }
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
stage=application_tests
cd "$work"
AF06_DISPOSABLE=YES_DISPOSABLE_ONLY HOME="$work/lab-home" node "$bundle/run-local.mjs" "$work/repo" "$work" "$work/status.env" "$REPORT"
echo 'AF06 suite completed; shutting down disposable laboratory.'
