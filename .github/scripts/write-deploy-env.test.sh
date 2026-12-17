#!/usr/bin/env bash
set -euo pipefail

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
test_dir=$(mktemp -d)
trap 'rm -rf -- "$test_dir"' EXIT

if env -i PATH="$PATH" "$script_dir/write-deploy-env.sh" "$test_dir/missing.env" >/dev/null 2>&1; then
  echo "expected missing deployment settings to fail" >&2
  exit 1
fi

assert_absent() {
  if grep -Fq "$1" "$2"; then
    echo "Unexpected key $1 in $2" >&2
    exit 1
  else
    # grep returns 1 for no match and 2 for an unreadable file.
    [[ $? == 1 ]]
  fi
}

export BACKUP_DIR="$test_dir/backups"
export CORS_ORIGINS='https://one.example.test,https://two.example.test'
export DEPLOY_IMAGE_TAG='abc123'
export DISCORD_BOT_TOKEN='discord-bot-token'
export DISCORD_CLIENT_ID='client id'
export DISCORD_CLIENT_SECRET='discord-client-secret'
export DISCORD_REDIRECT_URI='https://web.example.test/discord/callback'
export LASTFM_API_KEY='lastfm-key'
export LASTFM_REDIRECT_URI='https://web.example.test/lastfm/callback'
export LASTFM_SHARED_SECRET='lastfm-secret'
export MARQUINHOS_API_KEY='api-key'
export MARQUINHOS_CRYPTO_SALT='crypto-salt'
export MARQUINHOS_DECRYPTION_KEY="decryption\$key"
export MARQUINHOS_SECRET_KEY='secret-key'
export MARQUINHOS_TOKEN='bot-token'
export OPENAI_API_KEY='openai-key'
export POSTGRES_PASSWORD='pg-password'
export REDIS_PASSWORD='redis#p@ss/word%'
export SPOTIFY_CLIENT_ID='spotify-client'
export SPOTIFY_CLIENT_SECRET='spotify-secret'
export VITE_API_ORIGIN='https://activity.example.test'
export VITE_DISCORD_CLIENT_ID='discord-client-id'
export ALLOW_NON_SPOTIFY_SCROBBLES='false'
export DISCORD_MAIN_GUILD_ID='123456789012345678'
export MARQUINHOS_AI_ENABLED='true'
export MARQUINHOS_WEB_URL='https://web.example.test/space path'
export WORDLE_ACHIEVEMENTS_ENABLED='true'

"$script_dir/write-deploy-env.sh" "$test_dir/deploy/.env"

[[ $(stat -c '%a' "$test_dir/deploy/.env" 2>/dev/null || stat -f '%Lp' "$test_dir/deploy/.env") == 600 ]]
grep -Fq "CORS_ORIGINS='https://one.example.test,https://two.example.test'" "$test_dir/deploy/.env"
grep -Fq "DISCORD_CLIENT_ID='client id'" "$test_dir/deploy/.env"
grep -Fq "MARQUINHOS_WEB_URL='https://web.example.test/space path'" "$test_dir/deploy/.env"
assert_absent 'OPENAI_MODEL=' "$test_dir/deploy/.env"
grep -Fq "MARQUINHOS_WEB_URL='https://web.example.test/space path'" "$test_dir/deploy/bot.env"
grep -Fq "MARQUINHOS_DECRYPTION_KEY='decryption\$key'" "$test_dir/deploy/bot.env"
assert_absent 'MARQUINHOS_TOKEN=' "$test_dir/deploy/bot.env"
assert_absent 'OPENAI_API_KEY=' "$test_dir/deploy/api.env"
grep -Fq "POSTGRES_PASSWORD='pg-password'" "$test_dir/deploy/.env"
assert_absent 'POSTGRES_PASSWORD=' "$test_dir/deploy/api.env"
assert_absent 'POSTGRES_PASSWORD=' "$test_dir/deploy/bot.env"
grep -Fq "REDIS_PASSWORD='redis#p@ss/word%'" "$test_dir/deploy/.env"
assert_absent 'REDIS_PASSWORD=' "$test_dir/deploy/api.env"
assert_absent 'REDIS_PASSWORD=' "$test_dir/deploy/bot.env"
grep -Fq "REDIS_URL='redis://:redis%23p%40ss%2Fword%25@redis:6379'" "$test_dir/deploy/api.env"
grep -Fq "ALLOW_NON_SPOTIFY_SCROBBLES='false'" "$test_dir/deploy/api.env"
grep -Fq "DISCORD_MAIN_GUILD_ID='123456789012345678'" "$test_dir/deploy/api.env"
grep -Fq "WORDLE_ACHIEVEMENTS_ENABLED='true'" "$test_dir/deploy/api.env"
grep -Fq "MARQUINHOS_AI_ENABLED='true'" "$test_dir/deploy/bot.env"
assert_absent 'MARQUINHOS_AI_ENABLED=' "$test_dir/deploy/api.env"
assert_absent 'WORDLE_ACHIEVEMENTS_ENABLED=' "$test_dir/deploy/bot.env"
