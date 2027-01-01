# Operate daily Wordle

Use this guide to configure Terminhos, maintain its word banks, reconcile
achievements, and verify changes. The [daily Wordle implementation reference](wordle.md)
describes contracts and persistence. For the one-time legacy release procedure,
see the [global migration runbook](wordle-global-migration.md).

## Configure a play channel

1. Start the API and bot with the same `MARQUINHOS_API_KEY`.
2. In the target guild, run `/admin termo canal` as an administrator and select the Terminhos channel.
3. In that channel, submit `/termo palpite:<word>` with a word of the required length.
4. Run `/termo` without a guess to inspect your saved board.
5. Launch Terminhos in the Activity with the same Discord account and guild.

The command and Activity show the same persisted guesses. The Activity uses
Discord authentication and a scoped session token. Keep the bot API key in the
API and bot environments.

For the development stack, follow [local development](local-development.md).
Use `/dev-admin` and `/dev-termo` in `DEV_TEST_CHANNEL_ID` or its threads.
Scheduled rotations, status broadcasts, and the win poller are disabled in
development. An Activity solve therefore has no scheduled Discord announcement
in that environment.

To change the channel through the bot, run the channel command again. If you
change configuration directly through the API or database, restart the bot to
reload its cached channel configuration.

## NYT Wordle reveal

Apply migration 0043 before deploying the API and refreshing the bot commands.
In the same modal select a text channel for Wordle. Both games can share it.
Clear either selector to disable that destination. Grant View Channel, Send
Messages, Embed Links and Attach Files. Existing Terminhos channels are retained.
NYT announcements start disabled and do not run in development.

At midnight and on startup the bot requests only yesterday’s puzzle from
`www.nytimes.com/svc/wordle/v2/YYYY-MM-DD.json`. It checks the returned date,
edition and solution before rendering one PNG for all guilds. Preparation
errors from the NYT source retry every five minutes until the day changes.
Unavailable channels and confirmed Discord rejections get up to six retries
at five-minute intervals. If the channel changes before the reservation, the
scheduler checks the new destination on the next retry. Successful guilds
are skipped on later attempts. Each publication uses a Discord nonce to
deduplicate transport retries. Explicit resends use a fresh nonce.

The bot-authenticated GET and POST under `/api/wordle/config` read and save
the destinations. The modal includes its original destinations in `expected`.
A concurrent change returns HTTP 409. Reopen the modal to review the latest
settings before saving. POST accepts null to disable either channel. Omitting
`nytChannelId` preserves it. Before sending, POST `/api/wordle/nyt/claim`
checks the configured channel and reserves yesterday once per guild. The
reservation survives channel changes. A confirmed rejection releases the
matching claim ID via bot-authenticated POST `/api/wordle/nyt/release`.
An old ID cannot release a newer reservation. A repeat of an existing
reservation with `resend` set returns no releasable ID. If Discord times out or the process
stops after claiming, inspect the channel and logs before manually posting a
missing result. The bot will not automatically repeat an uncertain delivery.

## Publish yesterday’s results manually

Administrators can run `/admin termo anunciar` and choose Terminhos, Wordle
or both under `jogo`. Each game uses its configured channel. The command
always uses the previous day in the configured time zone and reports each
result privately. It never rotates the word or announces the new round.

Terminhos republishes the crossword and available final ranking on every
request. Wordle shares the scheduled reservation. Check the channel before
setting `reenviar-wordle:True` to repeat a reserved Wordle announcement.
In development the destination must also be the configured test channel.

## Set the day boundary

The API and the bot both read `WORDLE_TIMEZONE` and default to `America/Recife`.
They must agree: the bot uses it for the midnight schedule and for the date of
the board it closes, and the API uses it for the day of every guess.

For local configuration, set the variable in both `apps/api/.env` and
`apps/bot/.env` and restart the development stack. For a release, set the GitHub
Environment variable `WORDLE_TIMEZONE`; the [deployment workflow](deployment.md)
writes it to both services. Deploy the API and the bot together when it changes.

## Update accepted words

1. Edit `apps/api/wordlist.txt`, `apps/api/devaneios-wordlist.txt`, or both.
2. From the repository root, rebuild the validation bank.

   ```sh
   pnpm --filter marquinhos-web-api exec bun scripts/build-valid-guesses.ts
   ```

3. Inspect the generated diff in `apps/api/valid-guesses.txt`.
4. Rebuild and restart the API image.

The generator prints `valid-guesses.txt generated: <count> words`. The API image
build also runs the generator. For development, restart `pnpm run dev` to rebuild
changed image layers. A source-watch restart alone does not replace word files
copied into the image.

To review existing general-bank words, run `/admin wordlist review`. Choose
`keep` or `remove` for each entry. A removal affects future answers but leaves
the word valid as a guess. The queue seeds only when empty, so adding words to
the file does not extend an already seeded review queue.

## Test a new puzzle

Gameplay is global, and the answer is fixed for each Wordle date. The former
`/admin termo novo` reset operation is disabled because it cannot safely reset
one guild independently of everyone else.

Use an isolated test database and a different configured date to exercise a
fresh answer. Do not delete or reset today's shared game in a database with
real player progress.

## Zero-attempt draft wins

The API saves the Activity's typed row and the values delivered through bot
autocomplete. A draft never reveals whether it matches the answer. After the
configured Wordle date closes, a background finalizer runs on startup and every
30 seconds. It records a zero-attempt win only when the saved final draft still
matches the answer and the player has no accepted guesses that date. Keep the
API connected to the database so it can save delivered input; the bot cannot
persist edits Discord does not send to autocomplete. Player overview reads also
finalize that player's expired drafts. The finalizer retries pending achievement
awards after a failure.

## Seed the collection and reconcile awards

API startup seeds Wordle metadata from the source catalog. Eligible global
sessions participate without an activation command or session-version
boundary. Unlocks for active catalog IDs keep their timestamps and do not get
replayed for XP. Startup removes definitions and unlocks outside the active
catalog. The `wordle_v2_` prefix on IDs is historical naming, not a
runtime version. Startup stores Wordle conditions as null because evaluation
functions remain in the domain source.

Accepted guesses commit before achievement evaluation. Each new guess records
its community and pending award work in the same transaction. The API retries
pending awards on startup and every 30 seconds; one failed player's work does
not stop the others. Opening the Activity also reconciles the player's awards.
XP and unlocks are protected against duplicate retries. Public profile reads
do not run this general reconciliation, though they do finalize expired
drafts as described above.

Community album projections are queued transactionally when a player visits a
community or discovers a drawing. The same reconciliation job retries failed
projections independently, including existing discoveries queued by the album
projection migration. A failing community is retried after one minute.

Use the manual reconciliation command for catalog edits or older sessions that
do not have a pending guess record:

```sh
pnpm --filter marquinhos-web-api exec bun scripts/reconcileGlobalWordleAchievements.ts --user-id USER_ID --guild-id GUILD_ID
```

Set `DATABASE_URL` for the intended PostgreSQL database and run the script from
a checkout with dependencies installed. It reconciles one player's eligible
global sessions in the specified community context and reports newly awarded
achievements. Repeating it does not duplicate unlock rows or XP.

The release API image does not include `apps/api/scripts/`,
so run the command from a checkout with access to the target database. The bot's
optional `conquista` argument accepts an achievement ID or exact visible name to
show its drawing preview or saved evidence.

## Verify legal pattern examples

Run the verifier from the repository root.

```sh
bun apps/api/scripts/verifyWordlePatterns.ts
```

The JSON result must report 61 pattern identities and 356 witnesses, including
178 yellow witnesses. This count covers every base mask and variant separately
in green and yellow. The verifier checks source answer banks, accepted distinct
guesses, production feedback, and the default matcher. Yellow examples preserve
every previously discovered green position and finish with a solve. The preview
and evidence clients support six-column drawings such as `triangle_6`.

To regenerate the checked-in fixtures deterministically, run the following command.

```sh
bun apps/api/scripts/verifyWordlePatterns.ts --search
```

Source-bank examples do not establish live answer availability. Before deployment,
compare witness answers with the target database's used-word and banned-word sets.
The verifier deliberately reports that the live pool is unchecked.

## Verify a Wordle change

For the full isolated workspace checks, run this command from the repository root.

```sh
pnpm run dev:test
```

To run focused API tests on the host, set `TEST_DATABASE_URL` to a PostgreSQL
server whose account can create databases. Run the tests from `apps/api` so Bun
loads its database preload.

```sh
env TEST_DATABASE_URL=postgres://USER@HOST/DISPOSABLE_DB pnpm --filter marquinhos-web-api exec bun test \
	tests/wordle.test.ts \
	tests/wordle.spec.ts \
	tests/wordleAchievements.test.ts \
	tests/wordleAchievementProgression.test.ts \
	tests/wordleCatalogInitialization.test.ts \
	tests/wordleDrafts.test.ts \
	tests/gamification.integration.test.ts \
	tests/contracts/gamification.contract.test.ts \
	tests/contracts/wordle.contract.test.ts \
	tests/contracts/wordleAchievements.contract.test.ts \
	tests/protocols/wordle.protocol.test.ts \
	tests/userDeleteAllData.test.ts \
	tests/matchRoomWordle.test.ts
```

To check domain rules and Activity behavior, run the following commands.

```sh
bun test packages/domain/src/games/wordle
pnpm --filter marquinhosbot exec bun test src/commands/games/termo.test.ts src/ui/screens/termoAchievements.test.ts
pnpm --filter marquinhos-activity-client exec bun test src/games/wordle
pnpm --filter @marquinhos/domain typecheck
pnpm --filter @marquinhos/domain lint
```

Use the following suites when a change affects those parts of the implementation.

| Change                                                                  | Tests                                                                                                                                                                  |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Feedback, canonical spelling, and day counters                          | `apps/api/tests/wordle.test.ts`, `apps/api/tests/wordle.spec.ts`                                                                                                       |
| Draft edits, rollover, zero-attempt wins, and streak races              | `apps/api/tests/wordleDrafts.test.ts`                                                                                                                                  |
| Achievement awards, progression, hidden metadata, and backfill retries  | `apps/api/tests/wordleAchievements.test.ts`, `apps/api/tests/wordleAchievementProgression.test.ts`                                                                     |
| Catalog seeding, batched rewards, and generic achievement contracts     | `apps/api/tests/wordleCatalogInitialization.test.ts`, `apps/api/tests/gamification.integration.test.ts`, `apps/api/tests/contracts/gamification.contract.test.ts`      |
| Wordle HTTP and realtime payloads                                       | `apps/api/tests/contracts/wordle.contract.test.ts`, `apps/api/tests/contracts/wordleAchievements.contract.test.ts`, `apps/api/tests/protocols/wordle.protocol.test.ts` |
| Pure achievement rules and statistics                                   | `bun test packages/domain/src/games/wordle`                                                                                                                            |
| Board input, draft restoration, reveal timing, and achievement progress | `apps/activity/src/games/wordle/`                                                                                                                                      |
| Bot autocomplete drafts and achievement rendering                       | `apps/bot/src/commands/games/termo.test.ts`, `apps/bot/src/ui/screens/termoAchievements.test.ts`                                                                       |
| Data erasure and Wordle room initialization                             | `apps/api/tests/userDeleteAllData.test.ts`, `apps/api/tests/matchRoomWordle.test.ts`                                                                                   |
| SQLite import                                                           | `packages/database/src/etl/importSqlite.test.ts`                                                                                                                       |

For live acceptance, use a test guild and follow this sequence.

1. Submit a valid wrong guess through `/termo`.
2. Open the Activity and verify that the saved guess appears without another reveal.
3. Submit a duplicate guess and verify that the attempt count stays unchanged.
4. Change keyboard settings and reopen the Activity to verify persistence.
5. Solve the puzzle and inspect `/termo-conquistas` for the saved statistics and awards.
6. Outside development mode, verify that the configured channel receives one win announcement.

For migration work, follow the audit and rollback gates in the
[global migration runbook](wordle-global-migration.md). A guild request always
uses the same global answer and session for that date.

## Anúncios comunitários

Os anúncios e o resumo semanal começam desativados. Um administrador configura
`/admin termo anuncios`, escolhendo as opções e, se desejar, um canal. Sem canal
ou sem permissão de envio, eventos elegíveis permanecem pendentes. Páginas do
álbum só entram na fila de envio depois da virada da partida associada. O resumo
semanal inclui marcos elegíveis da semana encerrada e não é criado se não houver
novidades.

O envio usa uma chave por evento e um nonce estável. O Discord pode deduplicar
tentativas próximas, mas isso não comprova entrega exatamente uma vez. Se o envio
ou a confirmação falhar de forma ambígua, a fila registra o evento como incerto
e não o reenvia automaticamente. O administrador consulta `/admin termo incertos`,
confere o canal indicado e usa `/admin termo conciliar`: informe o ID da mensagem
quando ela existir, ou escolha a opção de ausência somente após confirmar que
nenhuma mensagem foi enviada. A segunda opção libera uma nova tentativa. Evite
liberá-la enquanto houver uma solicitação de envio ainda em andamento.

## Victory announcement recovery

Victory delivery uses `wordle_announcement_deliveries`, independently of the
community-event announcements above. Migration `0036` adds this ledger and
nullable achievement source session/date fields. Apply it through the normal
release migration process; tests use disposable PostgreSQL databases.

The bot lists pending wins for seven Wordle dates (100 candidates per poll),
claims a 120-second lease, then sends or edits and acknowledges the exact
revision. Concurrent command and scheduler attempts share the same claim.
Late awards update the original message and destination. Existing legacy claims
and the new ledger exclude each other to avoid mixed-version duplicate sends.

On an ambiguous send/ack failure, the bot searches at most ten pages of 100
messages for its own stable nonce. Missing history permission, absent nonce or
an inconclusive search leaves the delivery pending with a warning. Inspect the
original channel and logs; do not clear the ledger to force a resend. This
ledger is not reconciled by `/admin termo conciliar`, which owns community events.
A confirmed Discord `Unknown Message` makes a delivery terminal. No replacement
is posted. Achievement flag changes update the same message; disabling removes
its collage without suppressing the victory result. Historical unlock backfills
without source-session attribution never enter that collage.
