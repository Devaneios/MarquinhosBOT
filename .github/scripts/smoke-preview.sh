#!/usr/bin/env bash
set -euo pipefail
cd apps/activity/dist-preview
tmp=$(mktemp -d)
chrome=google-chrome
if [[ $OSTYPE == darwin* ]]; then chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'; fi
python3 -m http.server 18439 --bind 127.0.0.1 >"$tmp/http" 2>&1 &
server=$!
trap 'kill "$server" || true; rm -rf "$tmp"' EXIT
curl -fs --retry 5 --retry-connrefused http://127.0.0.1:18439/ >/dev/null
kill -0 "$server"
"$chrome" --headless --disable-gpu --no-first-run --user-data-dir="$tmp/profile" --remote-debugging-port=0 about:blank >"$tmp/log" 2>&1 &
browser=$!
trap 'kill "$browser" "$server" || true; wait || true; rm -rf "$tmp"' EXIT
for _ in {1..100}; do [[ -s "$tmp/profile/DevToolsActivePort" ]] && break; sleep .1; done
node ../../../.github/scripts/browser.mjs "$(head -1 "$tmp/profile/DevToolsActivePort")"
