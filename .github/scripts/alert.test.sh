#!/usr/bin/env bash
set -euo pipefail
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
export GITHUB_EVENT_PATH="$dir/run" GITHUB_REPOSITORY=test/example WEBHOOK=https://discord.com/api/webhooks/fixture
cat >"$dir/gh" <<'SH'
#!/usr/bin/env bash
if [[ $2 == */jobs ]]; then echo health; else echo "$PREVIOUS"; fi
SH
cat >"$dir/curl" <<'SH'
#!/usr/bin/env bash
cat > "$GITHUB_EVENT_PATH.body"
SH
chmod +x "$dir/gh" "$dir/curl"
export PATH="$dir:$PATH"
check() {
  rm -f "$dir/run.body"
  printf '{"workflow_run":{"name":"CI","head_branch":"main","event":"push","run_attempt":2,"id":1,"conclusion":"%s","html_url":"https://example.com"}}' "$2" >"$dir/run"
  PREVIOUS="$1" bash .github/scripts/alert.sh
  if [[ $3 == silent ]]; then
    test ! -e "$dir/run.body"
  else
    jq -e --arg prefix "$3" '(.content|startswith($prefix)) and .allowed_mentions.parse == []' "$dir/run.body" >/dev/null
  fi
}
check success failure 'Falha em health'
check failure failure silent
check failure success Recuperado
check success success silent
