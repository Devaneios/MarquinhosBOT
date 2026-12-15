---
title: Discord Activity authentication
description: How the Activity obtains a Discord identity and a credential for a Colyseus room.
---

The Activity establishes Discord identity when its authentication module loads. React reads the identity store and can request a retry. The handshake starts before the React application mounts, so a rendering failure does not prevent Discord authorization from starting. [Activity authentication entry point and identity store](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/activity/src/platform/discord/auth.ts)

```mermaid
sequenceDiagram
    participant A as Activity iframe
    participant D as Discord
    participant H as Marquinhos HTTP API
    participant R as Colyseus match room

    A->>D: Embedded App SDK ready and authorize
    D-->>A: Authorization code
    A->>H: POST /api/activities/token with code
    H->>D: Exchange code using Activity client credentials
    D-->>H: Discord access token
    H-->>A: Access token
    A->>D: SDK authenticate with access token
    D-->>A: Discord user
    A->>H: POST /api/activities/ws-session with access token and room scope
    H->>D: Resolve user and check guild membership when required
    H-->>A: Signed room credential and room key
    A->>R: Join or create match with token and key
    R-->>A: Admit user and send room_state
```

## Discord identity

The SDK requests `identify`, `guilds.members.read`, and `rpc.activities.write`. The HTTP API exchanges the authorization code using the Activity client credentials and returns the Discord access token. After SDK authentication, the iframe requires a guild ID and stores the user ID, guild ID, instance ID, and token for the rest of the Activity. Standalone development can use the SDK mock, which supplies a mock token and skips the code exchange. [SDK handshake](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/activity/src/platform/discord/auth.ts) · [Discord code exchange](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/api/src/integrations/discord/discord.service.ts) · [Activity HTTP contracts](https://github.com/Devaneios/MarquinhosBOT/blob/main/packages/contracts/src/http/routes/activity.ts)

### Discord Rich Presence

The Activity uses `rpc.activities.write` to show the current game, elapsed session time and a localized progress summary. The game route owns the clock. The rooms lobby shows the selected game, and changing games in a room resets the summary and clock. Spectators and queued members see role-specific text. Terminhos keeps its own screen and attempt descriptions.

Boards report public states through `useGameStatus`. In rooms without a board, `RoomProgress` reads validated messages from the existing connection. Keep guesses, answers, card faces, balances, bets, member IDs and room credentials out of the Discord payload. The publisher coalesces rapid updates, skips the standalone SDK mock and clears custom presence on exit. Rejected updates do not interrupt play.

### Icons and seat counts

Each game has a 1024 × 1024 PNG in `apps/activity/public/presence`. Production uses the public HTTPS Activity origin already configured in `VITE_API_ORIGIN`. Check that `/presence/wordle.png` on that host returns a PNG without authentication. Builds without an HTTPS origin use the Discord asset key `game-<game-id>`, which requires uploading the corresponding file in the Developer Portal.

Colyseus sends the optional `maxPlayers` field on the server-to-client `room_state` event. It reflects the room adapter's seat limit, including per-session overrides. Only members with role `player` count toward `party.size`. Spectators and queued users can see the same occupancy. Standalone multiplayer boards use their own seat list or Pong ruleset. Older servers without a capacity still display the game and timer. Solo games omit occupancy.

### Jogando agora

Open **Jogando agora** from the hub header. Its modal shows the other participants who share their game. **Compartilhar meu jogo** is off by default. The preference is local to the device, Discord user and guild. Enabling it shares the game and role with participants of this Activity instance and contributes to anonymous player counts in the voice channel. Discord's own profile sharing settings are independent. The hub resolves names through the SDK's participant list. **Jogar** opens a fresh game view. **Ver salas** opens the room browser, where normal admission rules apply.

`POST /api/activities/presence` accepts an Activity token, guild ID, instance ID and either a game and role or null to withdraw. The API verifies the token and guild membership and uses the existing Discord application ID and bot token to [check the application instance](https://docs.discord.com/developers/resources/application#get-application-activity-instance). Only Discord supplies the user and channel identifiers used for publication. Instance verification is cached for five seconds. Game and role are self-reported and never grant seats, rewards or permissions.

The hub refreshes every ten seconds. Active sharing refreshes every fifteen seconds and on transitions. Entries expire after 45 seconds without a refresh. Redis shares them across API replicas. A single development process can use the in-memory cache. A failed verification hides stale entries and retries automatically. The standalone SDK mock skips this network flow. Presence has a separate rate limit so polling cannot use the game session budget.

### Automatic voice channel status

The production bot polls `POST /api/activities/presence/voice` every fifteen seconds with bot authentication. The response contains only channel IDs and counts by game, excluding spectators and waiting players. Restrict eligible channels using Discord permission overrides. The bot needs View Channel and Set Voice Channel Status plus Manage Channels when disconnected from voice. It never joins voice to update a status. A guild with no eligible channels is skipped.

Before writing, the bot requests [channel info](https://docs.discord.com/developers/events/gateway-events#request-channel-info) through the Gateway. Missing snapshots, manual text and unchanged counts cause no write. The bot clears its own status when the last shared player leaves or expires. Reserve the format `🎮 Marquinhos · Terminhos (2) · Blackjack (1)` for the bot so it can recognize its previous text after restart. Manual updates racing a Discord write cannot be protected atomically. See [Set Voice Channel Status](https://docs.discord.com/developers/resources/channel#set-voice-channel-status).

To verify a deployment, open the same instance with two Discord accounts. Opt in on one and enter Terminhos. Check the other account's hub, the profile image and the aggregate channel status. Join a multiplayer room, switch games and check the new icon and occupancy. Return to the hub and confirm the entry disappears. Repeat with a manual voice status already set and confirm it stays intact.

### Deferred social features

5. Maintain one editable game panel in channel chat and remove it when empty.
6. Support invitations to a specific room with a validated join or spectate intent.
7. Offer voluntary sharing of highlights such as a first-guess win or jackpot.
8. Add opt-in spectator views for solo games with server-side filtering of hidden information.

## Room admission

`POST /api/activities/ws-session` resolves the Discord access token before issuing a five-minute room credential. Multiplayer sessions, Slots, Blackjack and daily Wordle require a guild membership check. `POST /api/activities/rooms` allocates a multiplayer room ID and returns the creator's credential directly. Multiplayer room keys identify the Activity instance, room, and game. Single-player and local keys include the authenticated user so players sharing an Activity instance get separate sessions. Card keys can also include a ruleset. [Activity controller and membership checks](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/api/src/modules/activity/activity.controller.ts) · [Token expiry](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/api/src/modules/activity/ws-session-token.ts) · [Room key construction](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/api/src/modules/activity/room-key.ts)

The Activity calls Colyseus `joinOrCreate('match', ...)` with the room credential and key. `MatchRoom.onAuth` verifies the credential, recomputes the key from the credential's identity, and checks it against the requested and target room. A multiplayer room that has switched games can still admit a credential for the same instance and room ID. Daily Wordle checks community access at admission. [Colyseus client connection](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/activity/src/platform/realtime/colyseus/connection.ts) · [Room admission and join state](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/api/src/realtime/MatchRoom.ts)

## Diagnose failures by stage

- **SDK identity fails or times out.** The client gives the handshake 15 seconds. On failure it clears the attempt and resets the SDK connection so a retry can start fresh. A missing guild ID means the player must launch inside a Discord server. [Authentication timeout and retry](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/activity/src/platform/discord/auth.ts)
- **The API refuses a room credential.** A `401` means Discord could not resolve the supplied token to a user. A `403` means the user failed the guild membership check. A `429` means the caller exceeded the shared Activity HTTP budget. [Activity access checks](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/api/src/modules/activity/activity-access.service.ts) · [Shared throttler](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/api/src/common/guards/shared-bucket-throttler.guard.ts)
- **Colyseus refuses admission after credential issuance.** Check whether the room credential expired and whether the request uses the matching room key. For multiplayer, compare the instance and room IDs on both sides. [Join implementation](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/activity/src/platform/realtime/colyseus/connection.ts) · [Room token and key checks](https://github.com/Devaneios/MarquinhosBOT/blob/main/apps/api/src/realtime/MatchRoom.ts)

## Blackjack

Open Blackjack from the Activity hub. The existing bot command remains available separately. Before deploying the API, run migration `0039_blackjack_tables` after the wallet migrations. Request `POST /api/activities/ws-session` with `game=blackjack` and `mode=single`. The API verifies guild membership. The match validates the signed game, private room key, guild and membership flag. Multiplayer room creation and switching are unavailable.

Send `blackjack_sync` after joining or reconnecting. The server sends `blackjack_state` with the wallet, exposed cards, zero-based active hand (null between rounds), allowed moves, five latest results and guild-scoped personal statistics. Card indices use ranks A through K within spades, hearts, diamonds and clubs in that order. The undealt deck and the hidden card stay on the server. Automatic reconnect reserves the seat for 30 seconds. After that, rejoining the same guild restores the hand from storage even from a different Activity instance.

Send `blackjack_action` with the latest `version` and `kind`. Only `deal` accepts a `bet` in positive multiples of 5 virtual coins up to the wallet balance. Other actions are `hit`, `stand`, `double` and `split`. Invalid messages receive `action_rejected`. Unavailable, unfunded and stale actions also receive a fresh state before rejection. Sync after a timeout instead of replaying a wager.

A fresh 52-card deck is shuffled for every round. The dealer stands on soft 17. A natural pays 3 to 2 (round a half coin up) unless both players have one, in which case the stake returns. Regular wins pay even money. Split one pair of matching ranks once. Split aces receive one card each and a split 21 is an ordinary win. Doubling a two-card hand takes one final card. The initial bet, split and double each debit the shared guild wallet immediately. The API locks the wallet row and stores each version, payment and hand together. Leaving never cancels a hand. Wins count profitable rounds and best measures net profit. The three personal milestones award no XP.

## Caça-níqueis (slots)

Launch Caça-níqueis from the Activity hub. The bot now offers six other games through `/games play`. Existing results retain the game ID `slots`.

Request `POST /api/activities/ws-session` with `game=slots` and `mode=single`. The API verifies guild membership. The match checks the signed membership, guild and private room key. Multiplayer creation and switching are unavailable.

The client sends `slots_sync` after joining or reconnecting. The server replies with `slots_state`. Send `slots_action` with the latest version and a kind of `spin`, `stop` or `restart`. Spins require a bet from 5 to 100 in steps of 5. The first spins of separate matches by the same player must be at least 15 seconds apart on the same API process. Invalid payloads and early starts receive `action_rejected`. Stale actions return the latest snapshot. Never replay a pending spin after a disconnect. The server reserves the seat for 30 seconds.

Each guild profile starts with 100 virtual coins, independent of XP. The bot reads the balance through `GET /api/gamification/level/:userId/:guildId` and shows it in `/level`. Migration `0037_guild_coins` initializes existing profiles. There is no automatic refill.

Only the server draws the three symbols. One conditional database update requires enough coins before the payout and applies the stake and gross prize together. A pair pays 2×. Triples pay 4× through 60×. The 512 equally likely outcomes return 489 stakes in total (95.51% on average). The client receives the updated guild balance in `slots_state.coins` and the session’s cumulative gross prizes in `total`. Insufficient funds return `action_rejected` without advancing the spin. Join and sync refresh the balance from storage.

The server includes cumulative stakes in `wagered`, up to five confirmed spins in `history` (newest first), and the delay before spinning in `waitMs` at publication. Compute session net as `total - wagered` independently of wallet changes. Spins are spaced at least 750 ms apart. For a valid action rejected due to timing or funds, the server sends the requester a fresh snapshot followed by `action_rejected`. Sync restores history and remaining delay without repeating a wager.

The session also reports `wins` (paying spins) and `best` (largest gross prize). Apply migration `0038_slots_stats` before deploying the API. Each funded spin updates the wallet and the player’s guild totals in one transaction. Earlier spins cannot be reconstructed. Opening the records panel sends `slots_records_request` without an identity. The server replies privately with `slots_records` using the verified player and guild. The payload includes spins, wins, wagered coins, gross prizes, highest prize and highest multiplier. Its `top` list contains up to five positive personal bests sorted by prize, with ties ordered by user ID. Only the prize and a self marker are sent for each entry. The three Slots achievements derive from these totals and grant no XP.

Fast mode shortens the visual spin from 5.75 to 1.65 seconds. Speed, sound and optional vibration preferences are stored locally when available. Reduced motion skips the roll. Use the lever or Space outside interactive controls to spin. The prize table shows gross payouts at the selected stake. Ending the game stops it for all tabs sharing that room. Stopping or disposing of a nonempty game records one solo result through gamification. Restarting clears the session totals. The wallet persists across restarts and room disposal.
