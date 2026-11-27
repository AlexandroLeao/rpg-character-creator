#!/usr/bin/env bash
# Called only by the parent inside a fresh unshared network namespace.
set -Eeuo pipefail
bundle=$1; work=$2; installation=$3; report=$4
ip link set lo up
test "$(ip -o link show | wc -l)" = 1
test -z "$(ip route show default)"
test -z "$(ip -6 route show default)"
# A normal return from the child runtime and empty listener inventory are required before writing the marker. The PID namespace is destroyed when its init exits.
export SUPABASE_URL=http://127.0.0.1:9 SUPABASE_PUBLISHABLE_KEY=af08-synthetic-placeholder-not-a-real-key VITE_SUPABASE_URL=http://127.0.0.1:9 VITE_SUPABASE_PUBLISHABLE_KEY=af08-synthetic-placeholder-not-a-real-key
python3 "$bundle/apply_headers.py" "$work/repo" "$bundle" "$report"
# Keep the laboratory preview adapter out of the application lint/unit scope.
mv "$work/repo/web/af08-preview.config.mjs" "$work/af08-preview.config.mjs"
export RUN_LOCAL_AUTH_INTEGRATION=0
rc=0
for app in api web; do
  (cd "$work/repo/$app"; timeout 180 npm run lint) || rc=$?
  printf '%s\n' "$rc" > "$report/$app-lint-exit.txt"
  if [[ $rc != 0 ]]; then echo "AF08 $app lint failed"; break; fi
  (cd "$work/repo/$app"; timeout 240 npm run test -- --reporter=json --outputFile="$work/$app-vitest.json") || rc=$?
  python3 "$bundle/regression.py" "$work/$app-vitest.json" "$app" "$rc" "$report/$app-unit.json" || rc=1
  if [[ $rc != 0 ]]; then echo "AF08 $app unit regression failed"; break; fi
done
if [[ $rc != 0 ]]; then
  if ! ss -ltnH | awk '{print $4}' | grep -Eq ':(18708|18709|18710|18711)$'; then touch "$work/runtime-exited"; fi
  exit "$rc"
fi
mv "$work/af08-preview.config.mjs" "$work/repo/web/af08-preview.config.mjs"
rc=0
(cd "$work/repo/api"; timeout 120 npm run build) || rc=$?
if [[ $rc == 0 ]]; then (cd "$work/repo/web"; timeout 240 npm run build) || rc=$?; fi
if [[ $rc != 0 ]]; then echo 'AF08 isolated build failed.'; printf 'build_exit=%s\n' "$rc" > "$report/build-status.txt"; if ! ss -ltnH | awk '{print $4}' | grep -Eq ':(18708|18709|18710|18711)$'; then touch "$work/runtime-exited"; fi; exit "$rc"; fi
printf 'api_build=0\nweb_build=0\n' > "$report/build-status.txt"
# Python finally handlers close owned services even on ordinary errors.
PYTHONDONTWRITEBYTECODE=1 timeout --signal=TERM --kill-after=30 720 python3 "$bundle/scan.py" "$work" "$installation" "$work/repo" "$report" || rc=$?
# Require the runtime report and check for remaining namespace listeners.
if [[ -f "$report/runtime-status.json" ]] && ! ss -ltnH | awk '{print $4}' | grep -Eq ':(18708|18709|18710|18711)$'; then
  touch "$work/runtime-exited"
fi
exit "$rc"
