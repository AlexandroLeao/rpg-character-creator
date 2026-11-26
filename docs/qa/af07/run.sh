#!/usr/bin/env bash
# Local disposable PostgreSQL only. No hosted connection, login or link.
set -Eeuo pipefail
umask 077
bundle=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
expected=d1167db0551160bdb1d29d6bb5500025e04df0fc
[[ $# == 1 && $1 == "$expected" ]] || { echo "Usage: bash run.sh $expected"; exit 2; }
(cd "$bundle"; sha256sum -c SHA256SUMS.txt)
report=$(mktemp -d "$PWD/af07-results.XXXXXXXX")
work=$(mktemp -d /tmp/adventure-files-af07.XXXXXXXX)
project="af07-qa-$(basename "$work" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9' | tail -c 9)"
stack=0; cleanup_state=not-started; stage=preflight
cleanup() {
 rc=$?; trap - EXIT; set +e
 if [[ $stack == 1 ]]; then
   cleanup_state=confirmed
   (cd "$work/repo"; timeout 120 "$work/bin/supabase" stop --no-backup > "$work/stop.log" 2>&1)
   stop_rc=$?; remaining=$(docker ps -aq); inventory_rc=$?
   if [[ $stop_rc != 0 || $inventory_rc != 0 || -n $remaining ]]; then cleanup_state=failed; rc=1; echo "Cleanup not confirmed; project=$project. Do not use global prune or stop --all."; fi
 fi
 printf 'exit_code=%s\nstack_attempted=%s\ncleanup=%s\nstage=%s\n' "$rc" "$stack" "$cleanup_state" "$stage" > "$report/run-status.txt"
 echo "AF07 stage=$stage exit=$rc cleanup=$cleanup_state"
 echo "Report: $report"
 if [[ $cleanup_state == failed ]]; then
   echo "Preserved isolated workdir: $work (do not share raw logs)."
 else
   rm -rf -- "$work"
 fi
 exit "$rc"
}
trap cleanup EXIT; trap 'exit 130' INT; trap 'exit 143' TERM
unset DOCKER_CONTEXT DOCKER_HOST SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_URL SUPABASE_HOME SUPABASE_SERVICES_HOSTNAME PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSERVICE PGSERVICEFILE PGOPTIONS PGSSLMODE HTTP_PROXY HTTPS_PROXY ALL_PROXY http_proxy https_proxy all_proxy
while IFS= read -r var; do unset "$var"; done < <(compgen -e | grep -E '^(SUPABASE_|GIT_CONFIG_|GIT_DIR$|GIT_WORK_TREE$)' || true)
export DOCKER_HOST=unix:///var/run/docker.sock NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost CI=true LC_ALL=C.UTF-8
[[ -S /var/run/docker.sock && $(uname -m) == x86_64 ]] || exit 2
for cmd in docker git curl python3 ss timeout sha256sum; do command -v "$cmd" >/dev/null; done
[[ -z $(docker ps -aq) ]] || { echo 'Existing containers: stop without interfering.'; exit 2; }
docker info --format 'Docker engine: {{.ServerVersion}}'; docker system df; df -h /tmp
[[ $(df -Pk /tmp | awk 'NR==2 {print $4}') -ge 7340032 ]] || { echo 'Less than 7 GiB free; stop.'; exit 2; }
if ss -ltnH | awk '{print $4}' | grep -Eq ':(5432[1-9]|54330)$'; then echo 'Local Supabase ports occupied.'; exit 2; fi
stage=offline_checks
PYTHONDONTWRITEBYTECODE=1 python3 "$bundle/test_lab.py"
stage=checkout
mkdir "$work/bin" "$work/home"; cd "$work"
# Isolate Git/Supabase configuration from user credentials and hosted linkage.
export HOME="$work/home" XDG_CONFIG_HOME="$work/home/.config" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0
export PATH="$work/bin:$PATH"
git init -q repo
git -C repo remote add origin https://github.com/AlexandroLeao/rpg-character-creator.git
git -C repo fetch --depth 1 origin "$expected"
git -C repo checkout --detach FETCH_HEAD
[[ $(git -C repo rev-parse HEAD) == "$expected" ]]
while read -r blob path; do
 [[ $(git -C repo hash-object "$path") == "$blob" ]] || { echo "Baseline mismatch: $path"; exit 2; }
 echo "Baseline verified: $path"
done < "$bundle/baseline.blobs"
[[ $(grep '^project_id =' repo/supabase/config.toml) == 'project_id = "rpg-character-creator"' ]]
sed -i "s/^project_id = .*/project_id = \"$project\"/" repo/supabase/config.toml
stage=cli
file=supabase_2.122.0_linux_amd64.tar.gz
base=https://github.com/supabase/cli/releases/download/v2.122.0
curl -fsSL --retry 2 "$base/checksums.txt" -o checksums.txt
awk -v f="$file" '$2==f {print $1 "  " $2}' checksums.txt > cli.sha256
[[ $(wc -l < cli.sha256) == 1 ]]
curl -fsSL --retry 2 "$base/$file" -o "$file"
sha256sum -c cli.sha256; tar -xzf "$file" -C bin supabase; rm "$file"
[[ $(supabase --version 2>/dev/null) == 2.122.0 ]]
cp cli.sha256 "$report/cli.sha256"
# Capture only tool versions and the immutable source commit.
printf 'baseline=%s\nsupabase_cli=2.122.0\n' "$expected" > "$report/versions.txt"
python3 --version >> "$report/versions.txt"
docker version --format 'Docker {{.Server.Version}}' >> "$report/versions.txt"
[[ $(df -Pk /tmp | awk 'NR==2 {print $4}') -ge 6291456 ]] || exit 2
stage=database_start
cd "$work/repo"
stack=1
echo "Starting disposable PostgreSQL project $project"
if ! timeout 900 supabase db start > "$work/start.log" 2>&1; then
 echo 'Database start failed; filtered diagnostics:'
 grep -Ei 'no space left on device|unknown flag|failed to pull|context deadline exceeded|address already in use' "$work/start.log" | cut -c1-160 | tail -8 || true
 exit 3
fi
container="supabase_db_$project"
[[ $(docker inspect -f '{{.Name}}' "$container") == "/$container" ]]
[[ $(docker inspect -f '{{.State.Running}}' "$container") == true ]]
image=$(docker inspect -f '{{.Config.Image}}' "$container")
[[ $image == public.ecr.aws/supabase/postgres:17.11.0.006 ]] || { echo "Unexpected database image: $image; stop for review."; exit 2; }
printf 'image=%s\nimage_id=%s\n' "$image" "$(docker inspect -f '{{.Image}}' "$container")" >> "$report/versions.txt"
stage=sql_tests
AF07_DISPOSABLE=YES_SYNTHETIC_ONLY PYTHONDONTWRITEBYTECODE=1 python3 "$bundle/lab.py" "$container" "$work/repo" "$report"
stage=complete
echo 'AF07 SQL checks passed; stopping disposable PostgreSQL.'
