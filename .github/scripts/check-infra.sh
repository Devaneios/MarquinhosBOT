#!/usr/bin/env bash
set -euo pipefail
# actionlint 1.7.12 predates GitHub Actions concurrency.queue. Check its value separately.
if grep -hE "^[[:space:]]+queue:" .github/workflows/*.yml | grep -vE "queue: (max|single)$"; then exit 1; fi
docker run --rm -v "$PWD:/repo:ro" -w /repo rhysd/actionlint:1.7.12 -ignore '^unexpected key "queue" for "concurrency" section'
for script in .github/scripts/*.sh deploy/*.sh; do bash -n "$script"; done
# Use dummy values only. Never read deployment credentials on a PR.
example=$(mktemp)
trap 'rm -f "$example"' EXIT
sed -E 's/^([A-Z_0-9]+)=$/\1=example/' deploy/.env.example >"$example"
DOCKER_GID=999 docker compose --env-file "$example" -f deploy/docker-compose.yml config -q
bash .github/scripts/sites.test.sh
docker run --rm -v "$PWD/deploy/nginx/previews.conf.example:/etc/nginx/conf.d/default.conf:ro" nginx:1.29-alpine3.22 nginx -t
bash .github/scripts/alert.test.sh
