#!/usr/bin/env bash
set -euo pipefail
[[ $TARGET == main || $TARGET == develop ]] || exit 1
[[ $(cat /etc/marquinhos-target) == "$TARGET" ]] || exit 1
state="$HOME/.local/state/marquinhos/$TARGET"
install -d -m 700 "$state"
base=$(cat "$state/healthy" 2>/dev/null || true)
if [[ $TARGET == main ]]; then
  [[ ! -e $state/paused ]] || { echo 'Production paused after failed rollout'; exit 1; }
  if [[ -n $base ]] && git merge-base --is-ancestor "$GITHUB_SHA" "$base"; then
    echo 'Already delivered or obsolete'
    exit 0
  fi
  [[ -z $base ]] || git merge-base --is-ancestor "$base" "$GITHUB_SHA"
fi
if [[ ${OPERATION:-} == reset-development ]]; then
  [[ $TARGET == develop && $CONFIRMATION == RESET-DEVELOPMENT ]] || exit 1
fi
if [[ -n ${OPERATION:-} || -e $state/dirty ]]; then base=''; fi
components=$(EVENT_BEFORE="$base" bash .github/scripts/deploy-components.sh)
echo "components=$components" >> "$GITHUB_OUTPUT"
