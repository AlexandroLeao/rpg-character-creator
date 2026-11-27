#!/usr/bin/env bash
# AF-09: disposable local application preparation. No service starts or Docker pulls.
set -Eeuo pipefail
umask 077
baseline=d1167db0551160bdb1d29d6bb5500025e04df0fc
repo=${1:?Usage: bash prepare-app.sh /path/to/baseline-checkout}
node_version=24.22.3
supabase_version=2.122.0
for t in git curl sha256sum python3 tar docker df awk; do command -v "$t" >/dev/null || { echo "Missing: $t"; exit 2; }; done
[[ $(uname -m) == x86_64 ]] || { echo 'Expected Linux x86_64'; exit 2; }
[[ $(git -C "$repo" rev-parse HEAD) == "$baseline" ]] || { echo 'Unexpected application baseline'; exit 2; }
[[ $(df -Pk /tmp | awk 'NR==2 {print $4}') -ge 7340032 ]] || { echo 'Less than 7 GiB free in /tmp; review required'; exit 2; }
work=$(mktemp -d /tmp/adventure-af09-local.XXXXXXXX)
cleanup() {
  rc=$?; trap - EXIT; set +e
  if ((rc != 0)); then
    echo "Preparation stopped (exit=$rc); removing only $work"
    rm -rf -- "$work"
  fi
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir "$work/app" "$work/home" "$work/bin" "$work/npm-cache" "$work/tmp"
cd "$work"
fetch() { curl -q --proto '=https' --proto-redir '=https' -fsSL --retry 3 --retry-delay 2 --connect-timeout 20 --max-time 300 "$1" -o "$2"; }
verify() {
  python3 - "$1" "$2" <<'PY'
import hashlib, pathlib, re, sys
checks, archive = map(pathlib.Path, sys.argv[1:])
expected=[]
for line in checks.read_text().splitlines():
    parts=line.split()
    if len(parts)==2 and parts[1].lstrip('*')==archive.name and re.fullmatch('[a-fA-F0-9]{64}',parts[0]):
        expected.append(parts[0].lower())
if len(expected)!=1: raise SystemExit('Missing or ambiguous official checksum: '+archive.name)
with archive.open('rb') as f: actual=hashlib.file_digest(f,'sha256').hexdigest()
if actual!=expected[0]: raise SystemExit('SHA256 mismatch: '+archive.name)
print(archive.name+' SHA256: OK')
PY
}
node_archive="node-v${node_version}-linux-x64.tar.xz"
node_url="https://nodejs.org/dist/v${node_version}"
fetch "$node_url/SHASUMS256.txt" node-checksums.txt
fetch "$node_url/$node_archive" "$node_archive"
verify node-checksums.txt "$node_archive"
tar -xJf "$node_archive"
rm -- "$node_archive"
sb_archive="supabase_${supabase_version}_linux_amd64.tar.gz"
sb_url="https://github.com/supabase/cli/releases/download/v${supabase_version}"
fetch "$sb_url/checksums.txt" supabase-checksums.txt
fetch "$sb_url/$sb_archive" "$sb_archive"
verify supabase-checksums.txt "$sb_archive"
python3 - "$sb_archive" "$work/bin/supabase" <<'PY'
import pathlib, shutil, sys, tarfile
with tarfile.open(sys.argv[1], 'r:gz') as t:
    members=[m for m in t.getmembers() if m.name in ('supabase','./supabase') and m.isfile()]
    if len(members)!=1: raise SystemExit('Unexpected CLI archive layout')
    with t.extractfile(members[0]) as src, open(sys.argv[2], 'xb') as dst: shutil.copyfileobj(src,dst)
pathlib.Path(sys.argv[2]).chmod(0o700)
PY
rm -- "$sb_archive"
node_bin="$work/node-v${node_version}-linux-x64/bin"
# Isolate application processes from inherited credentials and configuration.
clean() { env -i HOME="$work/home" TMPDIR="$work/tmp" PATH="$node_bin:$work/bin:/usr/bin:/bin" LC_ALL=C.UTF-8 "$@"; }
[[ $(clean node --version) == "v$node_version" ]] || exit 2
printf 'Node: '; clean node --version
printf 'npm: '; clean npm --version
sb_actual=$(clean supabase --version)
printf 'Supabase CLI: %s\n' "$sb_actual"
[[ $sb_actual == "$supabase_version" || $sb_actual == "v$supabase_version" ]] || { echo 'Unexpected Supabase CLI version'; exit 2; }
# Only tracked content of the reviewed commit, no .git, local .env or untracked files.
git -C "$repo" archive "$baseline" | tar -xf - -C "$work/app"
printf 'Application baseline: %s\n' "$baseline"
# Verify public registry sources/integrity from the existing lockfiles; never update locks.
python3 - "$work/app" <<'PY'
import json, pathlib, sys
from urllib.parse import urlsplit
root=pathlib.Path(sys.argv[1])
for name in ('api','web'):
    lock=json.loads((root/name/'package-lock.json').read_text())
    for p, item in lock['packages'].items():
        if not p: continue
        url=item.get('resolved')
        if url:
            u=urlsplit(url)
            if u.scheme!='https' or u.netloc!='registry.npmjs.org' or not item.get('integrity'):
                raise SystemExit(f'Unexpected lockfile source/integrity: {name}/{p}')
    print(name+' lockfile source check: OK')
PY
for p in api web; do
  echo "===== $p: locked dependencies ====="
  cd "$work/app/$p"
  clean npm ci --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org/ --cache "$work/npm-cache"
  clean npm ls --all > "$work/${p}-npm-ls.txt" 2>&1 || { tail -30 "$work/${p}-npm-ls.txt"; exit 2; }
  echo "$p dependency tree: OK"
done
cd "$work/app/api"
clean npm run build
cd "$work/app/web"
clean ./node_modules/.bin/tsc -b
cd "$work"
# Cache is disposable and no longer needed for these checks.
rm -rf -- "$work/npm-cache"
printf '\n===== DOCKER / STORAGE =====\n'
docker system df
docker info --format 'Docker root: {{.DockerRootDir}}'
docker ps -a --format '{{.Names}} {{.Status}}'
df -h /tmp "$HOME"
du -sh "$work" "$work/app/api/node_modules" "$work/app/web/node_modules"
printf '\nAF09 local application preparation: PASS\n'
printf 'Prepared workspace: %s\n' "$work"
printf 'No Docker images pulled; no Supabase, API, frontend or browser started.\n'
printf 'Temporary workspace retained for the next functional step; do not delete it yet.\n'
