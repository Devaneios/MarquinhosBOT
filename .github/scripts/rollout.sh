#!/usr/bin/env bash
set -euo pipefail
[[ $(cat /etc/marquinhos-target) == "$TARGET" ]] || exit 1
state="$HOME/.local/state/marquinhos/$TARGET"
touch "$state/dirty"
completed=()
recover() {
  trap - ERR
  if [[ $TARGET == main ]]; then touch "$state/paused"; fi
  for (( i=${#completed[@]}-1; i>=0; i-- )); do
    bash deploy/deploy.sh "rollback-${completed[i]}" || echo '::error::Manual recovery required'
  done
  exit 1
}
trap recover ERR
if [[ ${OPERATION:-} == reset-development ]]; then
  bash deploy/reset-development.sh
fi
read -ra targets <<< "$COMPONENTS"
for target in "${targets[@]}"; do
  bash deploy/deploy.sh "$target"
  completed+=("$target")
done
printf '%s\n' "$GITHUB_SHA" >"$state/next"
mv "$state/next" "$state/healthy"
rm -f "$state/dirty"
