#!/usr/bin/env bash
set -euo pipefail

script_dir=$(cd -- "$(dirname -- "$0")" && pwd)
repo=$(mktemp -d)
trap 'rm -rf -- "$repo"' EXIT
cd "$repo"
git init -q -b develop
git config user.name test
git config user.email test@example.com
git config commit.gpgsign false
git config core.hooksPath /dev/null

export GITHUB_EVENT_NAME=push GITHUB_REF=refs/heads/develop EVENT_BEFORE='' GITHUB_SHA=HEAD
expect() {
  local actual
  actual=$(bash "$script_dir/deploy-components.sh")
  if [[ $actual != "$1" ]]; then
    echo "Expected '$1', got '$actual'" >&2
    exit 1
  fi
}
change() {
  EVENT_BEFORE=$(git rev-parse HEAD)
  for file in "$@"; do
    mkdir -p "$(dirname "$file")"
    echo changed >> "$file"
  done
  git add .
  git commit -qm change
}

git commit --allow-empty -qm initial
expect 'api bot activity'
change README.md
expect ''
git tag v1
change apps/api/src/main.ts
expect api
change apps/bot/package.json
expect bot
GITHUB_REF=refs/tags/v2 expect 'api bot'
change apps/activity/achievement-art/review-status.json
expect 'bot activity'
change apps/activity/src/App.tsx
expect activity
change patches/example.patch
expect 'api bot activity'
GITHUB_EVENT_NAME=workflow_dispatch DISPATCH_COMPONENT=activity expect activity
GITHUB_EVENT_NAME=workflow_dispatch DISPATCH_COMPONENT=all expect 'api bot activity'
