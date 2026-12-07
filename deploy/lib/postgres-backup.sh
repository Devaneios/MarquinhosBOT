#!/usr/bin/env bash

# Writes a Postgres custom-format dump only after pg_restore can read it.
create_verified_postgres_dump() {
  local container=$1
  local user=$2
  local database=$3
  local dump=$4

  if ! docker exec "$container" \
        pg_dump -U "$user" -d "$database" --format=custom > "$dump.partial" \
     || [[ ! -s "$dump.partial" ]] \
     || ! docker exec -i "$container" pg_restore --list < "$dump.partial" >/dev/null; then
    rm -f "$dump.partial"
    return 1
  fi

  mv "$dump.partial" "$dump"
}
