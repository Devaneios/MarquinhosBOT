#!/usr/bin/env bash
set -euo pipefail

# Both bundles read the same generated directory. Render it once before
# launching the app builds, after the caller has checked Activity types.
failed=0
bun apps/activity/achievement-art/render.ts build
pnpm --parallel --filter marquinhosbot --filter marquinhos-activity-client run bundle &
bundles=$!
pnpm exec turbo run build --filter='!marquinhosbot' --filter='!marquinhos-activity-client' --force &
builds=$!
wait "$bundles" || failed=1
wait "$builds" || failed=1
if ((failed)); then exit 1; fi
