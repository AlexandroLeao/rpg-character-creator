#!/usr/bin/env bash
# AF-08: local read-only/anonymous passive HTTP observation in isolated network namespace.
set -Eeuo pipefail
umask 077
bundle=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
expected=d1167db0551160bdb1d29d6bb5500025e04df0fc
[[ $# == 1 && $1 == "$expected" ]] || { echo "Usage: bash run.sh $expected"; exit 2; }
(cd "$bundle"; sha256sum -c SHA256SUMS.txt)
report=$(mktemp -d "$PWD/af08-results.XXXXXXXX")
work=$(mktemp -d /tmp/adventure-files-af08.XXXXXXXX)
stage=preflight; runtime_attempted=0; cleanup_state=not-started
cleanup() {
 rc=$?; trap - EXIT; set +e
 if [[ $runtime_attempted == 1 ]]; then
   cleanup_state=confirmed
   # The scanner, app and probe are owned by the temporary network namespace.
   # No global process, Docker or hosted resource is stopped.
   if [[ ! -f "$work/runtime-exited" ]]; then cleanup_state=unconfirmed; rc=1; fi
 fi
 printf 'exit_code=%s\nruntime_attempted=%s\ncleanup=%s\nstage=%s\n' "$rc" "$runtime_attempted" "$cleanup_state" "$stage" > "$report/run-status.txt"
 echo "AF08 stage=$stage exit=$rc cleanup=$cleanup_state"
 echo "Report: $report"
 if [[ $cleanup_state == unconfirmed ]]; then
   echo "Preserved temporary workdir: $work (do not upload raw logs or sessions)."
 else
   rm -rf -- "$work"
 fi
 exit "$rc"
}
trap cleanup EXIT; trap 'exit 130' INT; trap 'exit 143' TERM
unset HTTP_PROXY HTTPS_PROXY ALL_PROXY http_proxy https_proxy all_proxy JAVA_OPTS JAVA_TOOL_OPTIONS JDK_JAVA_OPTIONS _JAVA_OPTIONS NODE_OPTIONS NODE_USE_ENV_PROXY NODE_TLS_REJECT_UNAUTHORIZED NPM_CONFIG_REGISTRY npm_config_registry SUPABASE_ACCESS_TOKEN SUPABASE_URL SUPABASE_PUBLISHABLE_KEY SUPABASE_SECRET_KEY SUPABASE_SERVICE_ROLE_KEY SUPABASE_ANON_KEY VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY VITE_AUTH_REDIRECT_ORIGIN VITE_TURNSTILE_SITE_KEY
export LC_ALL=C.UTF-8 NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost
mkdir "$work/home" "$work/tmp"
export HOME="$work/home" TMPDIR="$work/tmp" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 npm_config_userconfig="$work/user.npmrc" npm_config_globalconfig="$work/global.npmrc" npm_config_ignore_scripts=true npm_config_cache="$work/npm-cache" CI=true
 : > "$npm_config_userconfig"; : > "$npm_config_globalconfig"
for t in git curl sha256sum tar xz python3 java unshare ip ss df awk timeout; do command -v "$t" >/dev/null || { echo "Missing prerequisite: $t"; exit 2; }; done
[[ $(uname -m) == x86_64 ]] || { echo 'Expected Linux x86_64.'; exit 2; }
df -h /tmp; free -h
[[ $(df -Pk /tmp | awk 'NR==2 {print $4}') -ge 4194304 ]] || { echo 'Less than 4 GiB free; stop.'; exit 2; }
java_ver=$(java -version 2>&1); printf '%s\n' "$java_ver"
java_major=$(printf '%s\n' "$java_ver" | sed -nE 's/^(openjdk|java) version "([0-9]+).*/\2/p' | head -1)
[[ $java_major =~ ^[0-9]+$ && $java_major -ge 17 ]] || { echo 'Java 17+ required.'; exit 2; }
# Fail closed: a scanner is never started on the ordinary host network.
if ! unshare --user --map-root-user --net --pid --fork --kill-child=SIGKILL --mount-proc -- bash -c 'set -e; ip link set lo up; test "$(ip -o link show | wc -l)" = 1; test -z "$(ip route show default)"; test -z "$(ip -6 route show default)"'; then
 echo 'Network namespace unavailable. Stop before download or scanning; no fallback to host networking.'; exit 2
fi
echo 'Loopback-only network namespace preflight: PASS'
python3 --version
PYTHONDONTWRITEBYTECODE=1 python3 "$bundle/test_scan.py"
cd "$work"
stage=checkout
git init -q repo
git -C repo remote add origin https://github.com/AlexandroLeao/rpg-character-creator.git
git -C repo fetch --depth 1 origin "$expected"
git -C repo checkout --detach FETCH_HEAD
[[ $(git -C repo rev-parse HEAD) == "$expected" ]]
echo "BASELINE=$expected"
while read -r blob path; do
 [[ $(git -C repo hash-object "$path") == "$blob" ]] || { echo "Baseline mismatch: $path"; exit 2; }
 echo "Baseline verified: $path"
done < "$bundle/baseline.blobs"
stage=tool_integrity
nodefile=node-v24.22.3-linux-x64.tar.xz; nodebase=https://nodejs.org/dist/v24.22.3
curl -q -fsSL --retry 2 --max-time 180 "$nodebase/SHASUMS256.txt" -o node-checksums.txt
awk -v f="$nodefile" '$2==f {print $1 "  " $2}' node-checksums.txt > "$report/node.sha256"
[[ $(wc -l < "$report/node.sha256") == 1 ]]
curl -q -fsSL --retry 2 --max-time 300 "$nodebase/$nodefile" -o "$nodefile"
sha256sum -c "$report/node.sha256"; tar -xJf "$nodefile"; rm "$nodefile"
export PATH="$work/${nodefile%.tar.xz}/bin:$PATH"; hash -r
[[ $(node --version) == v24.22.3 ]]; node --version; [[ $(npm --version) == 11.19.1 ]]; npm --version
[[ $(npm config get userconfig) == "$npm_config_userconfig" && $(npm config get globalconfig) == "$npm_config_globalconfig" ]]
zapfile=ZAP_2.17.0_Linux.tar.gz
printf 'efe799aaa3627db683b43f00c9c210aea0b75c00cc8f0a0f0434d12bb3ddde5a  %s\n' "$zapfile" > "$report/zap.sha256"
curl -q -fsSL --retry 2 --max-time 600 "https://github.com/zaproxy/zaproxy/releases/download/v2.17.0/$zapfile" -o "$zapfile"
sha256sum -c "$report/zap.sha256"
mkdir zap-install; tar -xzf "$zapfile" -C zap-install; rm "$zapfile"
mapfile -t launchers < <(find "$work/zap-install" -type f -name zap.sh)
[[ ${#launchers[@]} == 1 ]] || { echo 'Unexpected ZAP archive layout.'; exit 2; }
installation=$(dirname "${launchers[0]}")
printf '%s\n' "$java_ver" > "$report/versions.txt"
printf 'node=%s\nnpm=%s\npython=%s\nzap_expected=2.17.0\n' "$(node --version)" "$(npm --version)" "$(python3 --version)" >> "$report/versions.txt"
stage=candidate_review
python3 "$bundle/candidate_dependencies.py" "$work/repo" "$bundle" "$report" stage
stage=candidate_audit
# Fresh audit of exact reviewed locks: any finding blocks installation.
for app in api web; do
 rc=0
 (cd "$work/repo/$app"; npm audit --package-lock-only --ignore-scripts --registry=https://registry.npmjs.org --json) > "$work/$app-audit.json" 2> "$work/$app-audit.err" || rc=$?
 python3 "$bundle/audit.py" "$work/$app-audit.json" "$work/repo/$app/package-lock.json" "$report/$app-audit.json" "$rc"
 python3 "$bundle/advisories.py" "$work/$app-audit.json" "$work/repo/$app/package-lock.json" "$report/$app-advisories.json" "$rc"
 [[ $rc == 0 ]] || { echo "Candidate audit findings remain; stop before install."; exit 2; }
done
stage=candidate_install
for app in api web; do
 (cd "$work/repo/$app"; npm ci --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org)
done
python3 "$bundle/candidate_dependencies.py" "$work/repo" "$bundle" "$report" verify
while read -r blob path; do case "$path" in api/package.json|api/package-lock.json|web/package.json|web/package-lock.json) continue;; esac; [[ $(git -C repo hash-object "$path") == "$blob" ]] || exit 2; done < "$bundle/baseline.blobs"
[[ $(df -Pk /tmp | awk 'NR==2 {print $4}') -ge 1048576 ]] || { echo 'Less than 1 GiB free after setup; stop.'; exit 2; }
stage=isolated_runtime
runtime_attempted=1
# Build and scan in the same new network namespace, no interfaces other than lo.
# A separate process group is owned/cleaned by scan.py for every service.
rc=0
unshare --user --map-root-user --net --pid --fork --kill-child=SIGKILL --mount-proc -- bash "$bundle/isolated.sh" "$bundle" "$work" "$installation" "$report" || rc=$?
# Do not claim cleanup on an interrupted namespace process.
[[ -f "$work/runtime-exited" ]] || { echo 'Isolated runtime exit marker absent.'; exit 1; }
[[ $rc == 0 ]] || exit "$rc"
stage=complete
echo 'AF08 combined regression complete; passive alerts still require triage.'
