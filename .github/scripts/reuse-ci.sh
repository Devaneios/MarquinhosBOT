#!/usr/bin/env bash
set -euo pipefail

# A branch and tag pushed together can become visible a few seconds apart.
for attempt in 1 2 3 4; do
  run_id=$(gh run list --workflow ci.yml --event push --branch main \
    --commit "$GITHUB_SHA" --limit 1 --json databaseId --jq '.[0].databaseId // empty')
  if [[ -n "$run_id" ]]; then break; fi
  if [[ "$attempt" == 4 ]]; then
    echo "No main CI run found. Running all checks in Deploy."
    echo "reused=false" >> "$GITHUB_OUTPUT"
    exit 0
  fi
  sleep 5
done

echo "Checking $GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$run_id"
while true; do
  run=$(gh run view "$run_id" --json headSha,status,conclusion,jobs)
  if jq -e '.status == "completed"' <<< "$run" >/dev/null; then break; fi
  sleep 15
done

if ! jq -e --arg sha "$GITHUB_SHA" '
  .headSha == $sha and .conclusion == "success" and
  any(.jobs[]; .name == "verify / checks" and .conclusion == "success")
' <<< "$run" >/dev/null; then
  echo "::error::CI run $run_id did not verify $GITHUB_SHA successfully."
  exit 1
fi
echo "reused=true" >> "$GITHUB_OUTPUT"
