#!/usr/bin/env bash
set -euo pipefail

script_dir=$(cd -- "$(dirname -- "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
export GITHUB_SHA=abc GITHUB_REPOSITORY=owner/repo GITHUB_SERVER_URL=https://github.com
export GITHUB_OUTPUT="$tmp/output"

sleep() { :; }
gh() {
  case "$2" in
    list)
      [[ "$*" == *"--workflow ci.yml --event push --branch main --commit abc "* ]] || return 1
      if [[ $scenario == missing ]]; then return 0; fi
      if [[ $scenario == error ]]; then return 1; fi
      if [[ $scenario == delayed && ! -e "$tmp/listed" ]]; then
        touch "$tmp/listed"
        return 0
      fi
      echo 123
      ;;
    view)
      [[ $3 == 123 ]] || return 1
      local sha=abc status=completed result=success job=success
      case "$scenario" in
        delayed)
          if [[ ! -e "$tmp/waited" ]]; then
            touch "$tmp/waited"
            status=in_progress
          fi ;;
        mismatch) sha=def ;;
        failure|cancelled) result=$scenario ;;
        skipped) job=skipped ;;
      esac
      printf '{"headSha":"%s","status":"%s","conclusion":"%s","jobs":[{"name":"verify / checks","conclusion":"%s"}]}\n' \
        "$sha" "$status" "$result" "$job"
      ;;
    *) return 1 ;;
  esac
}
export -f gh sleep
export tmp scenario
for scenario in success delayed missing failure cancelled skipped mismatch error; do
  : > "$GITHUB_OUTPUT"
  if bash "$script_dir/reuse-ci.sh" > "$tmp/log"; then
    case "$scenario" in
      success|delayed) grep -qx reused=true "$GITHUB_OUTPUT" ;;
      missing) grep -qx reused=false "$GITHUB_OUTPUT" ;;
      *) echo "Unexpected success for $scenario"; exit 1 ;;
    esac
  else
    [[ $scenario =~ ^(failure|cancelled|skipped|mismatch|error)$ && ! -s "$GITHUB_OUTPUT" ]]
  fi
done
[[ -e "$tmp/waited" ]]
