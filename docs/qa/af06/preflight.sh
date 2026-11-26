#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
bundle=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
(cd "$bundle"; sha256sum -c SHA256SUMS.txt)
report=$(mktemp -d "$bundle/af06-preflight-results.XXXXXXXX")
work=$(mktemp -d /tmp/adventure-files-af06.XXXXXXXX)
stage=preflight
cleanup(){ rc=$?; trap - EXIT; set +e; rm -rf -- "$work"; clean=confirmed; [[ ! -e "$work" ]] || { clean=failed; rc=1; }; printf 'exit_code=%s\ncleanup=%s\nstack_attempted=0\n' "$rc" "$clean" > "$report/run-status.txt"; echo "AF06 stage=$stage exit=$rc cleanup=$clean"; echo "Report: $report"; exit "$rc"; }
trap cleanup EXIT; trap 'exit 130' INT; trap 'exit 143' TERM
# No Docker, sudo, system installation, hosted app, or Cypress Cloud.
echo '=== AF06 | Linux prerequisites ==='
grep -E '^(ID|VERSION_ID)=' /etc/os-release; uname -m; df -h /tmp; free -h
[[ $(uname -m) == x86_64 ]] || { echo 'Unsupported architecture for this probe'; exit 2; }
[[ $(df -Pk /tmp | awk 'NR==2 {print $4}') -ge 3145728 ]] || { echo 'Less than 3 GiB free; stop.'; exit 2; }
command -v ss >/dev/null
if ss -ltnH | awk '{print $4}' | grep -Eq ':18706$'; then echo 'Probe port in use'; exit 2; fi
packages=(libgtk-3-0t64 libgbm-dev libnotify-dev libnss3 libxss1 libasound2t64 libxtst6 xauth xvfb)
missing=()
for p in "${packages[@]}"; do
  if [[ $(dpkg-query -W -f='${Status}' "$p" 2>/dev/null || true) == 'install ok installed' ]]; then echo "$p: installed"; else echo "$p: missing"; missing+=("$p"); fi
done
if ((${#missing[@]})); then
  echo 'Required package gate blocked; read-only APT simulation follows.'
  LC_ALL=C apt-get -s --no-install-recommends --no-remove install "${missing[@]}" || true
  exit 2
fi
command -v Xvfb >/dev/null; command -v xauth >/dev/null
stage=node24
cd "$work"; mkdir home tmp project
nodefile=node-v24.22.3-linux-x64.tar.xz; dist=https://nodejs.org/dist/v24.22.3
curl -fsSL --retry 2 "$dist/SHASUMS256.txt" -o node-checksums.txt
awk -v f="$nodefile" '$2==f {print $1 "  " $2}' node-checksums.txt > node.sha256
[[ $(wc -l < node.sha256) == 1 ]]
curl -fsSL --retry 2 "$dist/$nodefile" -o "$nodefile"
sha256sum -c node.sha256; tar -xJf "$nodefile"; rm "$nodefile"
nodepath="$work/${nodefile%.tar.xz}/bin:/usr/local/bin:/usr/bin:/bin"
# No inherited tokens, Cypress recording keys, proxy overrides, or user npm config.
cleanenv=(env -i PATH="$nodepath" HOME="$work/home" TMPDIR="$work/tmp" CI=true LC_ALL=C.UTF-8 npm_config_userconfig=/dev/null npm_config_cache="$work/npm-cache" CYPRESS_CACHE_FOLDER="$work/cypress-cache" CYPRESS_DISABLE_GUEST_TELEMETRY=1 CYPRESS_CRASH_REPORTS=0 NO_PROXY=127.0.0.1,localhost AF06_DISPOSABLE=YES_SYNTHETIC_ONLY)
"${cleanenv[@]}" node --version; "${cleanenv[@]}" npm --version
[[ $("${cleanenv[@]}" node --version) == v24.22.3 ]]
cp "$bundle/"{package.json,package-lock.json,audit-gate.cjs,audit-gate.test.cjs,cypress.config.cjs,probe.cjs} project/
cp -r "$bundle/"{evidence,cypress} project/
cd project
stage=dependency_gate
"${cleanenv[@]}" node --test audit-gate.test.cjs
rc=0; "${cleanenv[@]}" npm audit --package-lock-only --ignore-scripts --registry=https://registry.npmjs.org --json > "$work/audit.json" || rc=$?
"${cleanenv[@]}" node audit-gate.cjs package-lock.json "$work/audit.json" | tee "$report/audit-summary.json"
[[ $rc == 0 ]]
cp package-lock.json "$report/package-lock.json"
"${cleanenv[@]}" npm ci --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org
"${cleanenv[@]}" node audit-gate.cjs package-lock.json "$work/audit.json" >/dev/null
stage=binary_install
# Explicit official installer only, after the frozen dependency gate.
"${cleanenv[@]}" timeout 600 node node_modules/cypress/bin/cypress install
stage=binary_verify
"${cleanenv[@]}" timeout 120 node node_modules/cypress/bin/cypress verify
"${cleanenv[@]}" node node_modules/cypress/bin/cypress version | tee "$report/versions.txt"
[[ $("${cleanenv[@]}" node node_modules/cypress/bin/cypress version --component package) == 16.3.0 ]]
[[ $("${cleanenv[@]}" node node_modules/cypress/bin/cypress version --component binary) == 16.3.0 ]]
stage=synthetic_probe
"${cleanenv[@]}" timeout 180 node probe.cjs "$report/probe.json"
stage=complete
echo 'AF06 PREFLIGHT: 1/1 synthetic browser tests; no application tests executed.'
