#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "usage: $0 <api|bot|activity|all>" >&2
  exit 2
fi

component=$1
root_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
source "$root_dir/deploy/lib/postgres-backup.sh"
env_file="$root_dir/deploy/.env"

[[ -f "$env_file" ]] || { echo "missing deployment environment file" >&2; exit 1; }
if [[ -z "${BACKUP_DIR-}" ]]; then
  backup_dir_line=$(grep -E '^BACKUP_DIR=' "$env_file" | tail -n 1 || true)
  if [[ -n "$backup_dir_line" ]]; then
    BACKUP_DIR=${backup_dir_line#BACKUP_DIR=}
    if [[ "$BACKUP_DIR" == \'*\' ]]; then
      BACKUP_DIR=${BACKUP_DIR#\'}
      BACKUP_DIR=${BACKUP_DIR%\'}
      BACKUP_DIR=${BACKUP_DIR//\\\'/\'}
    elif [[ "$BACKUP_DIR" == \"*\" ]]; then
      BACKUP_DIR=${BACKUP_DIR#\"}
      BACKUP_DIR=${BACKUP_DIR%\"}
    fi
  fi
fi
[[ -n "${BACKUP_DIR-}" ]] || { echo "BACKUP_DIR is required" >&2; exit 1; }

# MIGRATION_BREAKING marks a release whose migration cannot be undone by
# redeploying the previous image (the contract release). Reject anything
# ambiguous before changing anything, rather than guess.
case "${MIGRATION_BREAKING:-0}" in
  1|true|TRUE|yes|YES) migration_breaking=1 ;;
  0|false|FALSE|no|NO|"") migration_breaking=0 ;;
  *)
    echo "MIGRATION_BREAKING must be 1 or 0 (got '${MIGRATION_BREAKING}')" >&2
    exit 2
    ;;
esac
postgres_backup=""

docker info >/dev/null
docker_gid=$(getent group docker | cut -d: -f3)
[[ -n "$docker_gid" ]] || { echo "docker group is required" >&2; exit 1; }

compose() {
  DOCKER_GID="$docker_gid" docker compose --env-file "$env_file" -f "$root_dir/deploy/docker-compose.yml" "$@"
}

tag_rollback_image() {
  local container=$1
  local image=$2
  local current_image

  current_image=$(docker inspect --format '{{.Config.Image}}' "$container" 2>/dev/null || true)
  [[ -n "$current_image" ]] && docker tag "$current_image" "$image:rollback"
  return 0
}

tag_sandbox_rollback_image() {
  local current_image

  current_image=$(docker inspect --format '{{range .Config.Env}}{{println .}}{{end}}' marquinhos-api 2>/dev/null | sed -n 's/^SANDBOX_IMAGE=//p' || true)
  [[ -n "$current_image" ]] && docker tag "$current_image" marquinhos-sandbox:rollback
  return 0
}

backup_api_data() {
  local timestamp

  install -d -m 700 "$BACKUP_DIR"
  timestamp=$(date -u +%Y%m%dT%H%M%SZ)
  docker run --rm \
    -v marquinhos-api-data:/data:ro \
    -v "$BACKUP_DIR":/backup \
    alpine:3.21 \
    tar -C /data -czf "/backup/marquinhos-api-$timestamp.tar.gz" .
  # Absent on the first Postgres deploy; nothing to dump yet.
  if docker inspect marquinhos-postgres >/dev/null 2>&1; then
    if [[ "$(docker inspect --format '{{.State.Running}}' marquinhos-postgres 2>/dev/null || true)" != "true" ]]; then
      compose up --detach --wait --wait-timeout 90 postgres
    fi
    local dump="$BACKUP_DIR/marquinhos-postgres-$timestamp.dump"
    # Only a dump that pg_restore can read becomes a backup; otherwise stop
    # before the API (and its migrations) is touched.
    if ! create_verified_postgres_dump \
      marquinhos-postgres marquinhos marquinhos "$dump"; then
      echo "Postgres backup failed verification; aborting before the API is touched." >&2
      exit 1
    fi
    postgres_backup=$dump
    echo "Verified Postgres backup: $dump"
  fi
  find "$BACKUP_DIR" -maxdepth 1 -type f \
    \( -name 'marquinhos-api-*.tar.gz' -o -name 'marquinhos-postgres-*.dump' \) \
    -mtime +14 -delete
}

rollback_api() {
  if docker image inspect marquinhos-api:rollback >/dev/null 2>&1; then
    DEPLOY_IMAGE_TAG=rollback compose up --detach --no-deps --force-recreate --wait --wait-timeout 90 api
  fi
}

rollback_bot() {
  if docker image inspect marquinhos-bot:rollback >/dev/null 2>&1; then
    DEPLOY_IMAGE_TAG=rollback compose up --detach --no-deps --force-recreate --wait --wait-timeout 90 bot
  fi
}

rollback_activity() {
  if docker image inspect marquinhos-activity:rollback >/dev/null 2>&1; then
    DEPLOY_IMAGE_TAG=rollback compose up --detach --no-deps --force-recreate --wait --wait-timeout 90 gateway
  fi
}

deploy_api() {
  backup_api_data
  tag_rollback_image marquinhos-api marquinhos-api
  tag_sandbox_rollback_image
  [[ "${SKIP_BUILD:-0}" == "1" ]] || compose build api sandbox
  compose up --detach --wait --wait-timeout 90 postgres redis
  if [[ ${TARGET:-} == develop ]]; then
    compose run --rm --no-deps -T -e NODE_ENV=development api bun scripts/prepareDevelopmentWordle.ts
  fi
  # Generous: the first Postgres boot also imports the SQLite data before the
  # API reports healthy.
  if ! compose up --detach --no-deps --force-recreate --wait --wait-timeout 300 api; then
    echo "API failed health check. Inspect logs on the host." >&2
    if [[ "$migration_breaking" == "1" ]]; then
      compose stop api || true
      echo "Breaking database migration failed. API remains stopped; restore ${postgres_backup:-the saved Postgres backup} and start the matching image manually before resuming traffic." >&2
      exit 1
    fi
    rollback_api || true
    exit 1
  fi
}

deploy_bot() {
  tag_rollback_image marquinhos-bot marquinhos-bot
  [[ "${SKIP_BUILD:-0}" == "1" ]] || compose build bot
  if ! compose up --detach --no-deps --force-recreate --wait --wait-timeout 120 bot; then
    echo "Bot failed health check. Inspect logs on the host." >&2
    rollback_bot || true
    exit 1
  fi
  if [[ "${REGISTER_SLASH_COMMANDS:-1}" == "1" ]]; then
    compose run --rm --no-deps -T bot bun dist/register-slash-commands.js || { rollback_bot; exit 1; }
  fi
}

deploy_activity() {
  tag_rollback_image marquinhos-gateway marquinhos-activity
  [[ "${SKIP_BUILD:-0}" == "1" ]] || compose build gateway
  if ! compose up --detach --no-deps --force-recreate --wait --wait-timeout 90 gateway; then
    echo "Gateway failed health check. Inspect logs on the host." >&2
    rollback_activity || true
    exit 1
  fi
}

case "$component" in
  rollback-api) rollback_api ;;
  rollback-bot) rollback_bot ;;
  rollback-activity) rollback_activity ;;
  api)
    deploy_api
    ;;
  bot)
    deploy_bot
    ;;
  activity)
    deploy_activity
    ;;
  all)
    deploy_api
    deploy_bot
    deploy_activity
    ;;
  *)
    echo "unknown deployment component: $component" >&2
    exit 2
    ;;
esac
