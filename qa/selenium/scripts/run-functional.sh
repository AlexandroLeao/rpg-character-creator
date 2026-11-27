#!/usr/bin/env bash
set -Eeuo pipefail
w=$(cd -- "$(dirname -- "$0")" && pwd)
p=$1
report=$2
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
exec timeout --kill-after=15 600 unshare --user --map-root-user --net --pid --fork --kill-child=SIGKILL --mount-proc -- bash "$w/isolated.sh" env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin HOME="$w/home" TMPDIR="$w/tmp" LC_ALL=C.UTF-8 MAVEN_SKIP_RC=true MAVEN_OPTS="-Duser.home=$w/home -Djava.io.tmpdir=$w/tmp" AF09_CHROME="$w/browser/chrome-linux64/chrome" AF09_DRIVER="$w/driver/chromedriver" AF09_ACCOUNTS="$p/accounts.tsv" AF09_STAGES="$report/functional-stages.txt" python3 "$w/bridge.py" "$p" "$w/apache-maven-3.10.2/bin/mvn" -o -B -ntp -C -s "$w/settings.xml" -gs "$w/global-settings.xml" "-Dmaven.repo.local=$w/repository" -f "$w/module/pom.xml" -Dtest=FunctionalTest test
