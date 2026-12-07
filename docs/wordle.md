# Terminhos architecture

Terminhos is one daily game shared by the Discord bot and Activity. A date has
one answer and each player has one session, regardless of which Discord
community they open it from. Guild IDs remain part of requests because
participation, announcements, rankings, and community features still need to
know where a player showed up.

This page describes the current ownership boundaries and progress model. For
the release procedure and preservation gates, see
[Wordle global migration](wordle-global-migration.md) and
[Wordle operations](wordle-operations.md).

## Capability map

| Responsibility                                                                   | Owner                                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTP entry point, stable gameplay operations, channel configuration              | [`wordle.controller.ts`](../apps/api/src/modules/wordle/wordle.controller.ts), [`wordle.service.ts`](../apps/api/src/modules/wordle/wordle.service.ts), [`wordle.module.ts`](../apps/api/src/modules/wordle/wordle.module.ts) |
| Global answer, player session, drafts, leaderboard and announcement coordination | [`gameplay/`](../apps/api/src/modules/wordle/gameplay)                                                                                                                                                                        |
| Combined stats, achievements, unlocks, settings and profile projections          | [`progression/`](../apps/api/src/modules/wordle/progression)                                                                                                                                                                  |
| Guild participation, albums, goals, gallery, bingo and challenges                | [`community/`](../apps/api/src/modules/wordle/community)                                                                                                                                                                      |
| Retryable Discord notification delivery                                          | [`notifications/`](../apps/api/src/modules/wordle/notifications)                                                                                                                                                              |
| Candidate, validation and reviewed word lists                                    | [`words/`](../apps/api/src/modules/wordle/words)                                                                                                                                                                              |
| Source inventory, explicit cutover and migration-only reconciliation             | [`migration/`](../apps/api/src/modules/wordle/migration)                                                                                                                                                                      |
| Game-day policy and startup gate                                                 | [`wordle-date.ts`](../apps/api/src/modules/wordle/wordle-date.ts), [`wordle-readiness.ts`](../apps/api/src/modules/wordle/wordle-readiness.ts)                                                                                |
| Request and Activity message schemas                                             | [`HTTP contracts`](../packages/contracts/src/http/routes/wordle.ts), [`Activity messages`](../packages/contracts/src/activity/games/wordle.ts)                                                                                |
| Pure feedback, stats, achievement and streak rules                               | [`packages/domain/src/games/wordle/`](../packages/domain/src/games/wordle)                                                                                                                                                    |

Runtime services must not import cutover implementations. Migration scripts
and migration tests use those functions directly. Startup reads the receipt
through the readiness check; it never runs a conversion or selects guild
gameplay as a fallback.

## Progress model

The global game stores its answer in `wordle_global_days` and one player session
per user/date in `wordle_global_sessions`. Drafts and accepted-guess events are
also global. The shared `wordle_used_words` pool stays global, so an answer used
in one community is not selected again elsewhere.

`wordle_community_daily_presence` records where players participated. That
community projection supplies guild leaderboards, announcements, first-solver
credit, and community features without making the answer or session guild
specific.

The earlier release stored sessions, drafts, answers, and streak snapshots by
guild. Those original rows remain intact as legacy history. They are read for
combined lifetime totals and for historical guild boards when the answer is
known. If the answer was never stored, the historical board is unavailable;
the session still contributes its supported lifetime counters. Different games
from two guilds on the same date remain distinct games, while streak
calculation counts a solved calendar date once.

At cutover, `wordle_legacy_progress` stores each player's current streak, best
streak, last solved date, and cutoff date. This is an anchor for continuing the
streak in the new global game. It does not fabricate old answers, solve times,
accepted-guess events, or board evidence. Current and best lifetime statistics
are exposed by `WordleHistoryService` in
[`progression/wordle-history.service.ts`](../apps/api/src/modules/wordle/progression/wordle-history.service.ts).

Achievements in the current catalog keep their original unlock timestamp
and use the current catalog definition. API startup removes definitions and
unlocks outside this catalog. Current answer-, timing-, and drawing-based
achievements still require eligible evidence-backed boards. Aggregate legacy
totals only advance lifetime counters and streaks.

## Daily leaderboard ordering

Daily community rankings put wins first, then fewer attempts. A draft win counts
as one attempt and follows a real first-guess solve. Equal results are ordered
by the time the answer was solved, so starting earlier does not win a tie.
Unknown historical solve times sort after known times for the same score;
creation time and user ID break remaining ties. This applies to both global
results and historical guild boards. No historical solve times are invented.

## Cutover receipt and startup

The standalone audit and cutover tools take an explicit source tag and date.
The audit records stable keyed hashes of protected source rows without
publishing guesses or connection details. Cutover verifies the source again,
creates carryover/community projections transactionally, and writes the
`global-only-v003` receipt. It does not create historical global answers or
sessions.

API startup runs schema migrations and any configured one-time SQLite import,
then requires a valid receipt before seeding defaults, finalizing drafts, or
starting maintenance. A legacy database without the verified cutover stays
closed. A fresh database must be initialized with an explicit `fresh` receipt.
See the [global migration runbook](wordle-global-migration.md) before preparing
a release.

`forceNewWord` is disabled in global mode and returns HTTP 409. The answer
rotates by date, and a request from another community opens the same session
and draft.

## HTTP and Activity boundary

The bot uses the contract-derived HTTP client. The Activity uses Discord
authentication and a short-lived session token for the shared Colyseus match
room. Both pass a guild ID for community attribution; authenticated user
identity is resolved or checked at the boundary. The active contract schemas
remain the source of request and response shapes.

The Activity persists typed rows as drafts with optimistic revisions. Drafts do
not reveal whether they match the answer. After the day closes, the finalizer
may turn a matching complete draft into a zero-attempt win when the user has no
accepted guesses for that date. Guess persistence commits before achievement
evaluation; a temporary award failure does not reject an accepted guess.
Pending evaluations are persisted and retried by the API. Activity guesses carry
an idempotency key, allowing a lost reply to be recovered without another
attempt or XP award. The bot also reuses a key when retrying a guess request and
pins that request to the daily date it fetched before submission.
The Activity requests a board snapshot after attaching its realtime listener
and after reconnecting, so an early initialization message cannot leave the
board waiting indefinitely.

## Data ownership and deletion

The database schema is defined in
[`packages/database/src/schema/wordle.ts`](../packages/database/src/schema/wordle.ts).
Legacy answers, sessions, drafts, streaks, used-word timestamps, settings,
review order, guild configuration, achievement definitions, unlocks, and XP
remain unchanged by the global cutover. The new receipt and carryover tables are
additive.

Account deletion removes both legacy and global user progress, including
`wordle_legacy_progress`. It retains shared daily answers and the global used
word pool, which are not owned by an individual user. See
[`UserService.deleteAllData()`](../apps/api/src/modules/user/user.service.ts).

### Activity collection and statistics

The personal achievement album groups emblems by family. Family, rarity,
ownership and name filters combine without changing the full-collection
progress. Locked emblems are greyscale with a lock; secret names and artwork
remain concealed until earned. Milestones retain their catalog progression.

The shared achievement detail shows saved drawing evidence before accepted
models. A version and color selector replaces repeated previews. Missing
historical evidence does not revoke an unlock. Collection details link to
their members and return to the collection without stacking dialogs.

Unlock banners keep their existing rarity effects and offer “Ver conquista”.
They show at most two cards below 640 px and three above it. Opening a detail
waits for letter reveal, suspends board input and freezes queued banners and
their visual/timer playheads. Closing restores the opener or board control.
Focus, hover and pressed touch also pause a banner's display time.

Statistics have their own header entry. After a solve finishes revealing,
both keyboards are replaced by the same full statistics panel below the
board. Opening statistics or details preserves the draft and current game.

### Achievement feature flag

`WORDLE_ACHIEVEMENTS_ENABLED` defaults to `false` in the API. Set it to `true`
and restart the API to enable achievement evaluation, XP awards, the Activity
collection and unlock banners. The bot keeps `/termo-conquistas` registered and
responds with an unavailable message while the flag is off. No client rebuild
or separate bot setting is required.

While disabled, overviews return `enabled: false`, an empty collection and player
statistics. Activity reads this state from server overviews and suppresses
achievement refresh polling and presentation. Server reconciliation leaves
pending awards untouched; accepted guesses and draft recovery still persist.
When enabled later, the next accepted guess or reconciliation evaluates eligible
saved history, including play while disabled. This is not a fresh-start boundary.
Existing unlocks, evidence and XP are preserved. Catalog seeding and database
migrations still run: this flag does not replace the global Wordle cutover or
undo migration cleanup. Showcase, rewards and album retain their existing hidden
Activity entry points.

### Victory achievement delivery

Victory announcements keep their existing result embed. A second embed in the
same message contains an illustrated collage of the achievements attributed to
that global session, including drawings earned before the solve. New unlocks
store their source session/date; historical reconciliation without accepted
pending session work has no public attribution. Existing unlocks and XP are
not rewritten. Non-winning unlocks remain visible in the Activity.

The bot-authenticated delivery contracts are `GET
/api/wordle/announcement-deliveries/:guildId` and `POST
/api/wordle/announcement-deliveries/{claim,complete,release}`. The declarations
in `packages/contracts/src/http/routes/wordle.ts` own payloads and validation.
Claims return an exclusive 120-second lease and a revision-fenced snapshot.
The delivery retains its original channel, stable nonce and acknowledged
message ID. Late achievements edit that message, preserving the result and
unrelated attachments. Turning the achievement flag off removes the collage
on the next delivery update while retaining the victory announcement.

The pending scan covers today and the previous six configured Wordle dates,
up to 100 candidates. An uncertain initial send requires positive recovery by
bot author and nonce from at most 1,000 recent channel messages. Inconclusive
recovery stays pending and logs a warning; it never authorizes a blind resend.
A deleted original message is terminal and is not replaced. See the operations
guide before diagnosing stalled deliveries. The bot build packages the existing
local achievement PNGs for collage rendering; no external image service is used.
