#!/usr/bin/env bash
set -euo pipefail

# Each API process owns its preload database. Keep the gateway on its own
# Vite server and bound concurrency so compiler jobs don't starve socket tests.
pnpm run test:deploy-env
pnpm --filter marquinhos-web-api run test --shard=1/2 &
first=$!
pnpm --filter marquinhos-web-api run test --shard=2/2 &
second=$!
pnpm exec turbo run test --filter='!marquinhos-web-api' --concurrency=2 &
workspace=$!
(
  pnpm run test:dev
  pnpm exec prettier --check "apps/*/src/**/*.{ts,tsx}" "apps/*/scripts/**/*.ts" "apps/*/tests/**/*.ts" "packages/*/src/**/*.ts"
  pnpm exec turbo run typecheck lint --concurrency=2
) &
static=$!

failed=0
for task in "$first" "$second" "$workspace" "$static"; do
  wait "$task" || failed=1
done
if ((failed)); then exit 1; fi

pnpm run bundle

# Reuse the validated references for the second base URL. Leave Pages in dist.
DOCS_GITHUB_PAGES=1 pnpm --filter @marquinhos/docs render
pnpm --filter @marquinhos/design-system build:storybook
mkdir -p apps/docs/dist/storybook
cp -R packages/design-system/dist/storybook/. apps/docs/dist/storybook/
