#!/usr/bin/env bash
set -euo pipefail
: "${BACKUP_DIR:?}"
shopt -s nullglob
dumps=("$BACKUP_DIR"/marquinhos-postgres-*.dump)
((${#dumps[@]})) || { echo 'No backup found'; exit 1; }
dump=${dumps[${#dumps[@]}-1]}
[[ -s $dump && -n $(find "$dump" -mmin -1560 -print) ]] || { echo 'Missing or stale backup'; exit 1; }
docker exec -i "${POSTGRES_CONTAINER:-marquinhos-postgres}" pg_restore --list <"$dump" >/dev/null
[[ ${1:-} == restore ]] || exit 0
# Anonymous volume removed with the container. No network, ports or production credentials.
id=$(docker run --rm -d --network none -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_USER=marquinhos   -e 'POSTGRES_INITDB_ARGS=--locale-provider=builtin --builtin-locale=C.UTF-8' postgres:17-alpine)
trap 'docker rm -f "$id" >/dev/null' EXIT
for _ in {1..60}; do
  if docker exec "$id" pg_isready -h 127.0.0.1 -U marquinhos >/dev/null; then break; fi
  sleep 1
done
# Suppress SQL and record values in public logs.
docker exec -i "$id" pg_restore -U marquinhos -d marquinhos --no-owner --no-acl --exit-on-error <"$dump" 2>/dev/null ||
  { echo 'Isolated restore failed'; exit 1; }
docker exec "$id" psql -U marquinhos -Xv ON_ERROR_STOP=1 -c 'SELECT coins FROM user_levels LIMIT 1' >/dev/null
