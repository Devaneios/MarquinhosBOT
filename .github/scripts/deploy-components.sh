#!/usr/bin/env bash
set -euo pipefail

# Emit a fixed, ordered set for Compose, Trivy and rollout. Never forward paths.
all='api bot activity'
base=$EVENT_BEFORE
if [[ -z $base ]] || ! git merge-base --is-ancestor "$base" "$GITHUB_SHA" 2>/dev/null; then
  echo "$all"
  exit 0
fi

files=$(git diff --name-only --no-renames "$base" "$GITHUB_SHA")
api=false
bot=false
activity=false
while IFS= read -r file; do
  case "$file" in
    apps/api/*) api=true ;;
    apps/bot/*) bot=true ;;
    apps/activity/achievement-art/*) activity=true; bot=true ;;
    apps/activity/*) activity=true ;;
    patches/*|.dockerignore|package.json|pnpm-lock.yaml|pnpm-workspace.yaml|turbo.json|packages/*|deploy/*|.github/scripts/*|.github/workflows/*)
      echo "$all"
      exit 0 ;;
  esac
done <<< "$files"

components=()
if $api; then components+=(api); fi
if $bot; then components+=(bot); fi
if $activity; then components+=(activity); fi
echo "${components[*]:-}"
