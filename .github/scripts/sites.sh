#!/usr/bin/env bash
set -euo pipefail
[[ $(cat /etc/marquinhos-target) == develop ]] || exit 1
root=/srv/marquinhos-previews
[[ -d $root && $DOMAIN =~ ^[a-z0-9.-]+$ ]] || exit 1
reconcile() {
  local number=$1 current site stage
  [[ $number =~ ^[1-9][0-9]*$ ]] || return 1
  site="$root/pr-$number"
  current=$(gh api "repos/$GITHUB_REPOSITORY/pulls/$number" --jq 'if .state=="closed" then "closed" else .head.sha end')
  if [[ $current == closed ]]; then
    rm -rf -- "$site" "$root/releases/$number"
    return
  fi
  [[ $GITHUB_EVENT_NAME == workflow_run && $current == "$SHA" ]] || return 0
  echo 'report=true' >> "$GITHUB_OUTPUT"
  [[ -f static-preview/index.html && -z $(find static-preview ! -type f ! -type d -print -quit) ]] || exit 1
  mkdir -p "$root/releases/$number"
  stage=$(mktemp -d "$root/releases/$number/site.XXXXXXXX")
  cp -R static-preview/. "$stage/"
  chmod -R u=rwX,go=rX "$stage"
  ln -s "$stage" "$stage.link"
  mv -Tf "$stage.link" "$site"
  find "$root/releases/$number" -mindepth 1 -maxdepth 1 -type d ! -path "$stage" -exec rm -rf -- {} +
  curl -fsS --retry 3 "https://pr-$number.$DOMAIN/" | cmp - "$stage/index.html"
}
if [[ -n $PR ]]; then
  reconcile "$PR"
else
  shopt -s nullglob
  for site in "$root"/pr-*; do reconcile "${site##*-}"; done
fi
