#!/usr/bin/env bash
set -euo pipefail
# Exercise atomic symlink replacement with GNU coreutils, including on macOS.
docker run --rm -i --network none -v "$PWD/.github/scripts/sites.sh:/sites.sh:ro" node:24-bookworm bash -eu <<'BASH'
echo develop >/etc/marquinhos-target
mkdir /srv/marquinhos-previews static-preview
gh() { echo "$HEAD_SHA"; }
curl() { cat static-preview/index.html; }
export -f gh curl
export GITHUB_OUTPUT=/tmp/result GITHUB_EVENT_NAME=workflow_run GITHUB_REPOSITORY=test/example DOMAIN=preview.invalid SHA=first HEAD_SHA=first PR=1
echo first >static-preview/index.html
bash /sites.sh
PR=2 bash /sites.sh
echo second >static-preview/index.html
HEAD_SHA=second bash /sites.sh
root=/srv/marquinhos-previews
test "$(cat "$root/pr-1/index.html")" = first
HEAD_SHA=second SHA=second bash /sites.sh
test "$(cat "$root/pr-1/index.html")" = second
test "$(cat "$root/pr-2/index.html")" = first
HEAD_SHA=closed bash /sites.sh
test ! -L "$root/pr-1"
test -f "$root/pr-2/index.html"
HEAD_SHA=closed PR='' GITHUB_EVENT_NAME=schedule bash /sites.sh
test ! -L "$root/pr-2"
BASH
