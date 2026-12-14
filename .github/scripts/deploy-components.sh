#!/usr/bin/env bash
set -euo pipefail

# Emit a fixed, ordered set for Compose, Trivy and rollout. Never forward paths.
all='api bot activity'
if [[ $GITHUB_EVENT_NAME == workflow_dispatch ]]; then
  case "$DISPATCH_COMPONENT" in
    all) echo "$all" ;;
    api|bot|activity) echo "$DISPATCH_COMPONENT" ;;
    *) exit 1 ;;
  esac
  exit 0
fi

if [[ $GITHUB_REF == refs/tags/* ]]; then
  base=$(git describe --tags --abbrev=0 --match 'v*' "$GITHUB_SHA^" 2>/dev/null || true)
else
  base=$EVENT_BEFORE
fi
# First release, new branch or unreachable force-push base.
if [[ -z $base ]] || ! git cat-file -e "$base^{commit}" 2>/dev/null; then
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
