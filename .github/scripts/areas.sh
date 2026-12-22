#!/usr/bin/env bash
set -euo pipefail
activity=false infra=false database=false
if [[ ${GITHUB_EVENT_NAME} == schedule || -z ${BASE_SHA:-} || ${BASE_SHA} =~ ^0+$ ]] || ! git cat-file -e "$BASE_SHA^{commit}" 2>/dev/null; then
  activity=true infra=true database=true
else
  files=$(git diff --name-only --no-renames "$BASE_SHA" HEAD)
  while IFS= read -r file; do
    case "$file" in
      apps/activity/*) activity=true ;;
      apps/api/*) database=true ;;
      deploy/*) infra=true ;;
      docs/*|apps/docs/*|apps/bot/*|*.md) ;;
      *) activity=true infra=true database=true ;;
    esac
  done <<< "$files"
fi
printf 'activity=%s\ninfra=%s\ndatabase=%s\n' "$activity" "$infra" "$database"
