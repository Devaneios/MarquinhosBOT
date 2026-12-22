#!/usr/bin/env bash
set -euo pipefail
[[ $GITHUB_EVENT_NAME == workflow_dispatch && $GITHUB_REF == refs/heads/develop ]] || exit 1
[[ $TARGET == develop && $(cat /etc/marquinhos-target) == develop ]] || exit 1
[[ $OPERATION == reset-development && $CONFIRMATION == RESET-DEVELOPMENT ]] || exit 1
export DOCKER_GID
DOCKER_GID=$(getent group docker | cut -d: -f3)
compose() { docker compose --env-file deploy/.env -f deploy/docker-compose.yml "$@"; }
compose up -d --wait postgres redis
compose stop bot api
bash deploy/backup.sh
compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U marquinhos -d postgres <<'SQL'
DROP DATABASE marquinhos;
CREATE DATABASE marquinhos OWNER marquinhos;
SQL
compose exec -T redis sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli -e FLUSHALL'
compose run --rm --no-deps -T -e NODE_ENV=development api bun scripts/prepareDevelopmentWordle.ts
compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U marquinhos -d marquinhos <<'SQL'
INSERT INTO user_levels(user_id,guild_id,coins) VALUES ('100000000000000001','100000000000000002',500);
SQL
