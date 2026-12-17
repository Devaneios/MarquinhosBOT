---
title: Daily Wordle
description: How Terminhos shares rounds, accepted guesses, draft revisions, and rollover across Discord and the Activity.
---

The daily answer and each player's accepted rows belong to the global Wordle date. A player can start with `/termo` in Discord and continue the same board in the Activity. Guild presence records where the player joined the round. That context supports community statistics and announcements. [Global game coordinator](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/api/src/modules/wordle/gameplay/wordle-global-game-coordinator.ts) · [Discord command](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/bot/src/commands/games/termo.ts) · [Activity room adapter](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/api/src/realtime/adapters/wordleAdapter.ts)

## Server appearance

Each Discord server uses the default Terminhos appearance until an administrator
selects Christmas. Administrators can apply either theme in Activity settings
or with `/admin termo tema`. The choice is available year-round and applies to
the Activity and the bot's rankings in that server. Activity clients refresh the
choice on focus and every 30 seconds. Existing Discord messages retain their
rendered appearance.

The Activity verifies guild membership and Discord administrator permissions
on the API before accepting a change. The API uses the bot credential to read
the authenticated member's roles and the guild's permissions. The settings
control appears after verification succeeds. The bot checks the interaction's
administrator permission before using its authenticated endpoint. The
`wordle_guild_themes` table stores the choice independently of announcement
channel configuration. Apply database migrations before deploying the API.
The bot also applies the theme to attempt, result, daily preview and crossword
images. The Christmas artwork is packaged with the bot and Activity. The game rules,
letter feedback, controls and player preferences remain unchanged.

## Submit, retry, and restore

The API normalizes guesses and checks them against the word bank and round rules. Accepted guesses are serialized for each player and stored with their scored feedback. When resending the same action, keep its request ID and guess so the API can replay the receipt. The date identifies the intended round. After a connection drop, reload the current snapshot before submitting new input. The Activity sends `wordle_sync` at join and after reconnect. A dropped Wordle client has a 30-second room reconnection window. [Guess persistence and receipts](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/api/src/modules/wordle/gameplay/wordle-global-gameplay.service.ts) · [Activity client sync](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/activity/src/platform/realtime/colyseus/connection.ts) · [Room reconnection](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/api/src/realtime/MatchRoom.ts)

An unfinished row is a revisioned draft. A write with an outdated expected revision returns the authoritative draft in a conflict result. A closed round cannot accept edits. After the date closes, the draft finalizer can award a zero-attempt win if the final saved draft matches the answer and the player made no accepted guesses. Discord edits reach the backend only when Discord delivers an autocomplete interaction. [Draft request and result schemas](https://github.com/Devaneios/MarquinhosBOT/blob/main/packages/contracts/src/wordle.ts) · [Draft lifecycle and scheduling](https://github.com/Devaneios/MarquinhosBOT/blob/main/docs/wordle-operations.md)

## Rollover

The bot and API must agree on `WORDLE_TIMEZONE`, which defaults to `America/Recife`. The first lookup for a new date creates that round. Repeated rollover requests reuse it. Development can replace the current global round for testing. Outside development, the replacement endpoint returns `409`. Run reset scenarios against an isolated database because a replacement affects every guild sharing that round. [Wordle service](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/api/src/modules/wordle/wordle.service.ts) · [Rollover operations](https://github.com/Devaneios/MarquinhosBOT/blob/main/docs/wordle-operations.md)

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

## Activity collection and statistics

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

## Victory achievement delivery

Victory announcements keep their existing result embed. A second embed in the
same message contains an illustrated collage of the achievements attributed to
that global session, including drawings earned before the solve. New unlocks
store their source session/date; historical reconciliation without accepted
pending session work has no public attribution. Existing unlocks and XP are
not rewritten. Non-winning unlocks remain visible in the Activity.

The bot-authenticated delivery contracts are `GET
/api/wordle/announcement-deliveries/:guildId` and `POST
/api/wordle/announcement-deliveries/{claim,complete,release}`. The declarations
in `packages/contracts/src/http/routes/wordle/` own payloads and validation.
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
