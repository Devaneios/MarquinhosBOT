#!/usr/bin/env bash
set -euo pipefail
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
export HOME="$dir" GITHUB_SHA=HEAD GITHUB_OUTPUT="$dir/output" TARGET=main
mkdir -p "$dir/.github/scripts" "$dir/deploy"
cp .github/scripts/{deploy-components,areas}.sh "$dir/.github/scripts/"
for name in rollout rollout-targets; do
  sed 's|/etc/marquinhos-target|"$HOME/target"|' ".github/scripts/$name.sh" > "$dir/$name"
done
cd "$dir"
git init -q -b main
git config user.name test
git config user.email test@example.com
git commit -qm baseline --allow-empty
export GITHUB_EVENT_NAME=push BASE_SHA=$(git rev-parse HEAD)
echo main >target
bash rollout-targets
grep -qx 'components=api bot activity' output
cat >deploy/deploy.sh <<'SH'
echo "$1" >> calls
[[ $1 != "${FAIL:-}" ]] || exit 1
SH
export COMPONENTS='api bot activity'
if FAIL=activity bash rollout; then exit 1; fi
diff -u <(printf '%s\n' api bot activity rollback-bot rollback-api) calls
if bash rollout-targets 2>/dev/null; then exit 1; fi
echo develop >target
if bash rollout-targets; then exit 1; fi
export TARGET=develop GITHUB_SHA=$BASE_SHA
if OPERATION=reset-development CONFIRMATION=wrong bash rollout-targets; then exit 1; fi
bash rollout-targets
bash rollout
mkdir -p apps/{api,activity}
touch apps/api/a
git add apps && git commit -qm api
touch apps/activity/b
git add apps && git commit -qm activity
export GITHUB_SHA=$(git rev-parse HEAD)
bash rollout-targets
[[ $(tail -1 output) == 'components=api activity' ]] || exit 1
diff -u <(printf '%s\n' activity=true infra=false database=true) <(bash .github/scripts/areas.sh)
touch package.json
git add package.json && git commit -qm shared
[[ $(bash .github/scripts/areas.sh | grep -c =true) == 3 ]] || exit 1
