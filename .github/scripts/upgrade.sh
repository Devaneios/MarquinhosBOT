#!/usr/bin/env bash
set -euo pipefail
[[ $TEST_DATABASE_URL =~ ^postgres://postgres:postgres@127\.0\.0\.1:[0-9]+/postgres$ ]] || exit 1
dir=$(mktemp -d)
db="compat_$$"
export DATABASE_URL="${TEST_DATABASE_URL%/*}/$db"
psql "$TEST_DATABASE_URL" -Xv ON_ERROR_STOP=1 -c "CREATE DATABASE $db"
cleanup() {
  psql "$TEST_DATABASE_URL" -X -c "DROP DATABASE $db"
  git worktree remove --force "$dir" || true
}
trap cleanup EXIT
base=${BASE_SHA:-HEAD^}
git rev-parse --verify "$base^{commit}" >/dev/null 2>&1 || base=HEAD^
git worktree add --detach "$dir" "$base"
migrate() {
  bun --no-env-file apps/api/scripts/prepareDevelopmentWordle.ts
}
sql() { psql "$DATABASE_URL" -XAtv ON_ERROR_STOP=1 -c "$1"; }
(cd "$dir"; HUSKY=0 pnpm install --frozen-lockfile --offline || HUSKY=0 pnpm install --frozen-lockfile; migrate)
sql "INSERT INTO user_levels(user_id,guild_id,coins) VALUES ('fixture','test',321)"
columns() {
  sql "SELECT table_name,column_name,udt_name FROM information_schema.columns WHERE table_schema='public' ORDER BY 1,2" | LC_ALL=C sort
}
columns >"$dir/before"
migrate
migrate
columns >"$dir/after"
LC_ALL=C comm -23 "$dir/before" "$dir/after" >"$dir/removed"
if [[ -s $dir/removed ]]; then
  echo 'Previous schema lost columns or changed types. Split the migration and review compatibility.'
  cat "$dir/removed"
  exit 1
fi
(cd "$dir"; migrate)
[[ $(sql "SELECT coins FROM user_levels WHERE user_id='fixture' AND guild_id='test'") == 321 ]] || exit 1
