#!/usr/bin/env bash
set -euo pipefail
run=$(jq -c .workflow_run "$GITHUB_EVENT_PATH")
field() { jq -r ".$1" <<<"$run"; }
api="repos/$GITHUB_REPOSITORY/actions"
id=$(field id)
attempt=$(field run_attempt)
if ((attempt > 1)); then
  previous=$(gh api "$api/runs/$id/attempts/$((attempt-1))" --jq .conclusion)
else
  previous=$(gh api "$api/workflows/$(field workflow_id)/runs?branch=$(field head_branch)&event=$(field event)&status=completed&per_page=100" |
    jq -r --argjson n "$(field run_number)" '[.workflow_runs[] | select(.run_number < $n and (.conclusion=="success" or .conclusion=="failure" or .conclusion=="timed_out"))][0].conclusion // ""')
fi
if [[ $(field conclusion) == success ]]; then
  [[ $previous == failure || $previous == timed_out ]] || exit 0
  status='Recuperado'
else
  [[ $previous != failure && $previous != timed_out ]] || exit 0
  jobs=$(gh api "$api/runs/$id/jobs" --jq '[.jobs[]|select(.conclusion=="failure" or .conclusion=="timed_out")|.name]|join(", ")')
  status="Falha em $jobs"
fi
[[ $WEBHOOK == https://discord.com/api/webhooks/* ]] || exit 1
jq -n --arg text "$status — $(field name) / $(field event) / $(field head_branch) <$(field html_url)>"   '{content:$text,allowed_mentions:{parse:[]}}' | curl -fsS --max-time 15 -H 'Content-Type: application/json' --data-binary @- "$WEBHOOK" >/dev/null
