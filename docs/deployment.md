# Deployment

The deployment unit is `deploy/docker-compose.yml`. It runs PostgreSQL, the API, bot, and static Activity gateway on a Docker network. PostgreSQL publishes no host port; only the API reaches it. The API publishes host loopback port 3106 and the gateway publishes host loopback port 5173. Cloudflare Tunnel is managed separately from this Compose file.

For daily work on your machine, use the separate [local development stack](local-development.md). Do not run `deploy/deploy.sh` for the edit/test loop.

Use [Operate daily Wordle](wordle-operations.md) for the Terminhos day boundary,
word-bank rebuilds, and achievement backfills. The
[implementation reference](wordle.md#current-integration-limits) records the current
midnight-summary behavior and the bot's fixed `America/Recife` schedule.

## GitHub Environments

Use **development** for `develop` only and **production** for `main` only. Configure custom deployment branch policies without tag patterns. Keep secrets and Discord applications separate. Use a dedicated **operations** environment restricted to `main` for the private `DISCORD_OPS_WEBHOOK` secret.

## Activation order

All repository variables below default to disabled when absent. Set them to the literal string `true` individually after checking each prerequisite. Never copy production keys into development.

1. Install the runners below. Verify their actual hosts before assigning labels. On each machine install a root-owned `/etc/marquinhos-target` containing one line, `develop` or `main`. Runner accounts need persistent home directories and exclusive use of their environment. Only trusted maintainers should be allowed to change workflows or push to development.
2. Check an internal PR against `main`. Require the GitHub Actions check **Ready to merge** with the branch up to date. Require a PR with zero mandatory approvals, no bypass, no deletion and no force push. Keep GitHub approval for all external contributors and never approve fork runs. The project skips fork PRs and gives the skipped job a different name. Repository owners cannot prevent someone from changing workflows on their own copy.
3. Activate `DEVELOPMENT_ENABLED` after setting the development environment values. Bring the new workflows into `develop` before testing. A push starts deployment independently of lint, tests and Trivy. Only one pending deployment survives while a rollout runs. The **Deploy** manual action on `develop` supports a full redeploy or **reset-development** with confirmation `RESET-DEVELOPMENT`. Reset stops the writers, takes a verified dump, recreates only the dev PostgreSQL database, clears the dedicated Redis instance and seeds the Wordle receipt and a sample balance. It does not wipe the API volume. Do not mount legacy SQLite data on this host.
4. Configure previews and maintenance below. Rehearse build failure, migration and rollback on dev. Before switching production restrict production credentials to `main` so older tag workflows cannot publish. Activate `PRODUCTION_ENABLED` for the first reviewed release. A push from a merged PR runs CI and production deployment in one workflow on the same commit. Tags, schedules and manual CI runs cannot release. To retry a failed production deployment rerun the original main push workflow after resolving the failure. Do not merge the workflow cutover until the host is ready.
5. Set `ALERTS_ENABLED` after configuring the operations webhook. Failures and recoveries for main CI, dev deployment, nightly jobs and maintenance go to Discord. Actions retains the diagnostic links. Test by failing an isolated run, fixing it and checking both notifications.

## Preview hosting

Set `PREVIEW_DOMAIN` to a dedicated hostname without scheme or path. Point wildcard DNS and HTTPS at the dev host. Adapt `deploy/nginx/previews.conf.example` to the hostname and connect the tunnel to loopback port 5180. Use an isolated domain without shared application cookies. Give the dev runner write access to `/srv/marquinhos-previews` and nginx read access. Install gh, curl and GNU coreutils. Set `PREVIEW_ENABLED` once routing works.

Internal PRs build static assets on hosted runners. The publisher on the default branch serves them at `https://pr-N.PREVIEW_DOMAIN`, validates the response and updates a single PR comment. Rerun **Activity preview** after a hosting failure. Publishing is advisory. Closing a PR removes its site and the daily job reconciles orphans. The preview uses simulated Discord identity, local HTTP fixtures and in-memory room messages. Test keyboard input and game navigation, not real matchmaking, scores or account persistence. Run `pnpm --dir apps/activity build:preview` and `bash .github/scripts/smoke-preview.sh` with Chrome installed to check the build.

## Scheduled checks

The full suite runs at 06:17 UTC and on shared changes. API changes exercise a disposable PostgreSQL upgrade, idempotence and the previous version's migration bootstrap. The schema guard rejects removed or retyped columns. Review semantic compatibility and data transformations separately. Activity changes exercise Chrome. Infrastructure changes validate Actions and Compose. Existing tests, formatting, lint, types, bundles and documentation stay mandatory.

Set `MAINTENANCE_ENABLED` only after checking the backup timer on the production host. Keep one daily invocation of `deploy/backup.sh` before 07:32 UTC. The workflow checks the newest dump (maximum age 26 hours) and scans the running application images and sandbox for critical vulnerabilities. At 08:12 UTC on the first of each month it restores the dump into a disposable PostgreSQL 17 container without networking, checks a read and removes the container. Reserve disk space for a full copy. Dispatch **Maintenance** with restore selected to rehearse. Dumps never leave the host through Actions.

## Environment configuration

Add these secrets to each environment:

- `DEEZER_ARL_COOKIE`
- `DISCORD_BOT_TOKEN`
- `DISCORD_CLIENT_SECRET`
- `KNOWLEDGE_BASE_API_KEY`
- `LASTFM_API_KEY`
- `LASTFM_SHARED_SECRET`
- `MARQUINHOS_API_KEY`
- `MARQUINHOS_CRYPTO_SALT`
- `MARQUINHOS_DECRYPTION_KEY`
- `MARQUINHOS_SECRET_KEY`
- `MARQUINHOS_SPREADSHEET_API_KEY`
- `MARQUINHOS_TOKEN`
- `OPENAI_API_KEY`
- `POSTGRES_PASSWORD`
- `SPOTIFY_CLIENT_SECRET`

Add the required variables `BACKUP_DIR`, `CORS_ORIGINS`, `DISCORD_CLIENT_ID`, `DISCORD_REDIRECT_URI`, `LASTFM_REDIRECT_URI`, `SPOTIFY_CLIENT_ID`, `VITE_API_ORIGIN`, and `VITE_DISCORD_CLIENT_ID`. Configure the remaining optional API and bot settings when their features are enabled.

`VITE_API_ORIGIN` is bundled into the Activity client and must be the public Activity origin. It is not secret. `CORS_ORIGINS` is a comma-separated exact-origin allowlist and must include that origin.

## Runner bootstrap

Use GitHub-hosted runners for PR builds and checks. The production queue serializes main CI and delivery. A newer PR update cancels obsolete verification. Protect the deployment runners from untrusted jobs, especially on this public repository.

Keep Docker BuildKit enabled on the runner. The API, bot and Activity Dockerfiles install from workspace manifests, patches and the frozen lockfile before copying source. Source-only builds can reuse the installation layer. Each image has a local pnpm store cache mount for dependency updates. Clearing the builder cache forces a cold build.

The Compose CPU limits support hosts with one vCPU. The API can use up to one vCPU and shares the host's CPU time with the other services.

Install a self-hosted GitHub Actions runner with the `devaneios-runner` label on development and `hostinger-runner` on production. The runner account must be in the Docker group and have Docker Compose v2 available. Create `BACKUP_DIR` with owner access for that account. The API sandbox mirror path defaults to `/opt/marquinhos/sandbox-mirror`; create and maintain it with `apps/api/scripts/sync-sandbox-mirror.sh` under a host timer before deploying the API.

Before the first release that uses global Wordle, complete the [Wordle cutover runbook](wordle-global-migration.md). Rehearse it on a restored backup, then schedule the live cutover with Wordle writers stopped. The API applies schema migrations at startup and requires a verified `global-only-v003` receipt before it can become healthy. A new database also needs an explicit `fresh` receipt from the runbook.

Each runner stores the last healthy commit under `~/.local/state/marquinhos/<branch>/healthy`. Missing or divergent dev history and incomplete rollouts force a full build. Other deployments select changed components since that commit. Production scans every selected image, including sandbox, before rollout. API deploys write a compressed snapshot of the SQLite volume and a `pg_dump` custom-format dump to `BACKUP_DIR`, retain fourteen days of backups, start PostgreSQL if it is not running, recreate only the API container, and roll back its image if the HTTP health check fails. The dump must pass `pg_restore --list` before it counts as a backup; if it does not, the deploy stops before the API is touched. The API applies pending migrations from `packages/database/drizzle` at startup.

## Cloudflare and Discord

Create one remotely managed Cloudflare Tunnel per deployed environment. A host-level connector reaches the gateway at `http://127.0.0.1:5173`. A separately managed connector container on the `marquinhos` Docker network can use `http://gateway:80`. Use the destination matching your connector placement; this Compose file does not start cloudflared.

In the Discord Developer Portal, map the Activity root to the gateway hostname and map `/api` and `/colyseus` to the same gateway hostname. The gateway routes API and Colyseus requests internally while serving the Activity build for browser routes.

The deploy refreshes global slash commands and preserves the existing Activity launch command, including its handler and visibility settings.

## Rollback

The deploy script retains the previously running image under a `rollback` tag (`marquinhos-api:rollback`) and automatically recreates a failed service from it. Inspect `docker logs marquinhos-api`, `marquinhos-bot`, or `marquinhos-gateway` after a failed workflow.

Schema changes ship as expand, then contract (see the Rollout section of [data-model.md](data-model.md)). That keeps the previous image compatible with the migrated database:

- **Expand release (normal case).** Migrations are additive, and triggers keep the legacy columns and tables the previous image uses in sync. Roll back by redeploying the previous image. No database restore is needed, and writes made since the migration are kept. To redo it by hand: `DEPLOY_IMAGE_TAG=rollback docker compose --env-file deploy/.env -f deploy/docker-compose.yml up --detach --no-deps --force-recreate --wait api`.
- **Contract changes.** Block incompatible migrations before merge. Remove dependencies in an earlier release, verify that the previous application works on the new schema and review any schema guard changes before contracting.

On failure the workflow attempts to roll back updated components in reverse order. It marks production `paused` in the runner state directory. Check containers, Discord command registration and the database on the host. If compatibility is uncertain, keep traffic stopped and follow the database recovery runbook. Never restore automatically. Once a known healthy state is confirmed, remove only the `paused` marker and rerun the corrected main workflow. The `dirty` marker forces a full rebuild.

## SQLite to PostgreSQL cutover

The import is automatic. Add `POSTGRES_PASSWORD` to the environment's secrets and deploy the API. On boot, after applying migrations and before seeding defaults or serving anything, the API finds the SQLite file at `SQLITE_PATH` (`/app/data/marquinhos.db`) and imports it once:

1. It saves a consistent snapshot next to the source as `/app/data/marquinhos.pre-postgres-<timestamp>.db` and imports from that snapshot. Restore that file to roll back.
2. It copies every table in one transaction, replacing the defaults seeded by earlier boots (`xp_config`, `achievements`, `ai_chat_config`). It refuses if any other table already has rows, and rolls back unless every table's row count matches the source.
3. In the same transaction it writes a row to `legacy_sqlite_import`. Every later boot sees that row and skips the import. The log line `db.legacy_sqlite_imported` carries the snapshot path and per-table counts.

If the import fails, the API does not start and the deploy rolls back to the previous (SQLite) image, whose data is untouched; the failed attempt's snapshot is deleted. Fix the cause and deploy again. The same import can be run by hand with `docker compose -f deploy/docker-compose.yml --env-file deploy/.env run --rm --no-deps api bun /app/packages/database/src/etl/importSqlite.ts /app/data/marquinhos.db`; it also stops if the marker row exists.

After a successful cutover, rolling back to the SQLite image drops anything written to PostgreSQL. Copy the snapshot out of the volume, then retire the legacy path in a later release: remove `SQLITE_PATH` and the `marquinhos-api-data` mount from the compose file, the import call in `apps/api/src/startup/startup.service.ts`, `packages/database/src/etl`, and the `legacy_sqlite_import` table (in a new migration).
