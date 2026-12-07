import { describe, expect, it } from 'bun:test';
import { registerMatchRoomTestServer } from './helpers/matchRoomTestSetup';
const { drainMessages, messageLog, nextMessage, pendingMessages, waitUntil } =
  await import('./helpers/colyseusTestServer');
const { roomKey } = await import('modules/activity/room-key');
const { mintWsSessionToken } = await import('./helpers/wsSessionTokens');
const { ACTION_REJECTED } =
  await import('@marquinhos/contracts/activity/protocol');
type ColyseusTestServer = import('@colyseus/testing').ColyseusTestServer;
let colyseus: ColyseusTestServer;
registerMatchRoomTestServer((server) => {
  colyseus = server;
});

describe('MatchRoom word games', () => {
  describe('Word Chain', () => {
    function wordChainCreds(
      userId: string,
      roomId: string,
      mode: 'single' | 'multi' = 'multi',
    ) {
      const key = roomKey({
        instanceId: 'inst-1',
        game: 'word-chain',
        mode,
        userId,
        roomId,
      });
      const token = mintWsSessionToken({
        userId,
        instanceId: 'inst-1',
        guildId: 'guild-1',
        mode,
        game: 'word-chain',
        roomId,
      });
      return { key, token };
    }

    it('seats a player into a word-chain room and returns the current word on init', async () => {
      const { key, token } = wordChainCreds('user-a', 'ROOM10');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'word-chain',
      });
      const client = await colyseus.connectTo(room, { token, roomKey: key });
      const messages = [await nextMessage(client, 'init')];
      expect(messages[0]).toHaveProperty('currentWord');

      client.leave();
    });

    it('acks a spectator/queued joiner with the current state without enrolling them as a turn-taking player', async () => {
      // WordChainSession.addPlayer() has no seat-capacity check of its
      // own — unlike CardTable/Dominoes/Snake/TowerUnstable (whose internal
      // cap equals maxPlayers, making a spectator's addPlayer call a
      // guaranteed no-op) — it unconditionally pushes the caller onto
      // `this.players` and `engine.addPlayer()`, enrolling them in
      // `state.players` and the turn order, same as
      // MinesweeperSession/TriviaQuizSession. So a 3rd joiner here must
      // never reach addPlayer(). Proven below: the 3rd joiner is absent
      // from `players` in their own init ack, and submitting a word as
      // them is rejected with "Not your turn" rather than being accepted
      // or crashing.
      const { key, token: tokenA } = wordChainCreds('user-a', 'ROOM10b');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'word-chain',
      });
      const clientA = await colyseus.connectTo(room, {
        token: tokenA,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: wordChainCreds('user-b', 'ROOM10b').token,
        roomKey: key,
      });
      const clientC = await colyseus.connectTo(room, {
        token: wordChainCreds('user-c', 'ROOM10b').token,
        roomKey: key,
      });

      const initMessages = [await nextMessage(clientC, 'init')];
      const ack = initMessages[0] as { players: { userId: string }[] };
      expect(ack.players.map((p) => p.userId).sort()).toEqual([
        'user-a',
        'user-b',
      ]);

      clientC.send('word', { word: 'abelha' });
      expect(
        await nextMessage<{ error: string }>(clientC, ACTION_REJECTED),
      ).toEqual({
        error: 'Not your turn',
      });

      clientA.leave();
      clientB.leave();
      clientC.leave();
    });

    it('delivers a live state broadcast to a spectator after a player submits a word — no separate spectator broadcast path needed', async () => {
      // Task 29 in the client plan assumed word-chain (like Battleship)
      // needed a NEW spectator-only broadcast path, modeled on
      // CardTableSession's addSpectator()/broadcastMaskedState() pattern.
      // It doesn't: WordChainSession's broadcaster.broadcast() is wired to
      // ctx.broadcast() in wordChainAdapter.ts's setup(), which is
      // Colyseus's own Room.broadcast() (MatchRoom.ts) — that reaches
      // every connected client in the room already, spectators included,
      // with no player-registration filtering. The one-time `init` ack a
      // spectator gets on join (tested above) was the only genuinely
      // missing piece, and it already existed before this test. This test
      // is the "prove it" companion to that reasoning: a spectator
      // receives the SAME 'state' broadcast a player's word submission
      // triggers, without ever being registered as a player.
      const { key, token: tokenA } = wordChainCreds('user-a', 'ROOM10d');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'word-chain',
      });
      const clientA = await colyseus.connectTo(room, {
        token: tokenA,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: wordChainCreds('user-b', 'ROOM10d').token,
        roomKey: key,
      });
      const clientC = await colyseus.connectTo(room, {
        token: wordChainCreds('user-c', 'ROOM10d').token,
        roomKey: key,
      });
      await room.waitForNextPatch();

      // currentTurn starts as '' (WordChainEngine.ts) and is claimed by
      // whichever seated player submits first, so clientA can move
      // unconditionally here without first inspecting whose turn it is.
      clientA.send('word', { word: 'abelha' });
      const spectatorState = await nextMessage<{ currentWord: string }>(
        clientC,
        'state',
        (state) => state.currentWord === 'abelha',
      );

      expect(spectatorState.currentWord).toBe('abelha');

      clientA.leave();
      clientB.leave();
      clientC.leave();
    });

    it('rejects a non-string word payload instead of throwing inside the engine', async () => {
      // WordChainEngine.submitWord() calls `word.trim().toLowerCase()`
      // unconditionally, so a non-string `word` reaching it (a number or
      // object survives the adapter's `?? ''`, which only replaces
      // null/undefined) would throw a TypeError instead of returning a
      // clean rejection. The adapter must guard with a `typeof` check
      // before calling handleWordSubmission.
      const { key, token: tokenA } = wordChainCreds('user-a', 'ROOM10c');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'word-chain',
      });
      const clientA = await colyseus.connectTo(room, {
        token: tokenA,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: wordChainCreds('user-b', 'ROOM10c').token,
        roomKey: key,
      });
      await room.waitForNextPatch();

      clientA.send('word', { word: 12345 });
      expect(
        await nextMessage<{ error: string }>(clientA, ACTION_REJECTED),
      ).toEqual({
        error: 'Invalid word',
      });

      // Proves the room/process survived: a well-typed word from the same
      // player is still accepted afterward.
      clientA.send('word', { word: 'abelha' });
      await nextMessage<{ currentWord: string }>(
        clientA,
        'state',
        (state) => state.currentWord === 'abelha',
      );
      expect(pendingMessages(clientA, ACTION_REJECTED)).toEqual([]);

      clientA.leave();
      clientB.leave();
    });
  });

  describe('Wordle Race', () => {
    function wordleRaceCreds(
      userId: string,
      roomId: string,
      mode: 'single' | 'multi' = 'multi',
    ) {
      const key = roomKey({
        instanceId: 'inst-1',
        game: 'wordle-race',
        mode,
        userId,
        roomId,
      });
      const token = mintWsSessionToken({
        userId,
        instanceId: 'inst-1',
        guildId: 'guild-1',
        mode,
        game: 'wordle-race',
        roomId,
      });
      return { key, token };
    }

    it('seats a player into a wordle-race room and returns the target word length on init', async () => {
      const { key, token } = wordleRaceCreds('user-a', 'ROOM11');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'wordle-race',
      });
      const client = await colyseus.connectTo(room, { token, roomKey: key });
      const messages = [await nextMessage(client, 'init')];
      expect(messages[0]).toHaveProperty('targetWordLength');

      client.leave();
    });

    it('keeps a spectator out of the race and rejects their guesses', async () => {
      const roomId = 'ROOM11b';
      const { key, token: tokenA } = wordleRaceCreds('user-a', roomId);
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'wordle-race',
      });
      const clients = [
        await colyseus.connectTo(room, { token: tokenA, roomKey: key }),
      ];
      for (let i = 1; i < 8; i++) {
        clients.push(
          await colyseus.connectTo(room, {
            token: wordleRaceCreds(`user-${i}`, roomId).token,
            roomKey: key,
          }),
        );
      }
      const spectatorToken = wordleRaceCreds('user-spectator', roomId).token;
      const spectator = await colyseus.connectTo(room, {
        token: spectatorToken,
        roomKey: key,
      });

      const raceSession = (
        room as unknown as {
          session: {
            getGameState(userId: string): {
              currentPlayerGuesses: unknown[];
              currentPlayerSolved: boolean;
              currentPlayerExhausted: boolean;
            };
          };
        }
      ).session;
      const spectatorState = raceSession.getGameState('user-spectator');
      expect(spectatorState.currentPlayerGuesses).toEqual([]);
      expect(spectatorState.currentPlayerSolved).toBe(false);
      expect(spectatorState.currentPlayerExhausted).toBe(false);

      spectator.send('guess', { guess: 'abrir' });
      expect(
        await nextMessage<{ error: string }>(spectator, ACTION_REJECTED),
      ).toEqual({
        error: 'Player not in room',
      });

      for (const c of clients) c.leave();
      spectator.leave();
    });

    it('rejects a non-string guess payload instead of throwing inside the engine', async () => {
      // WordleRaceEngine.submitGuess() calls `guess.trim().toLowerCase()`
      // unconditionally, so a non-string `guess` reaching it (a number or
      // object survives the adapter's `?? ''`, which only replaces
      // null/undefined) would throw a TypeError instead of returning a
      // clean rejection. The adapter must guard with a `typeof` check
      // before calling submitGuess.
      const { key, token } = wordleRaceCreds('user-a', 'ROOM11c');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'wordle-race',
      });
      const client = await colyseus.connectTo(room, { token, roomKey: key });
      await room.waitForNextPatch();

      client.send('guess', { guess: 12345 });
      expect(
        await nextMessage<{ error: string }>(client, ACTION_REJECTED),
      ).toEqual({
        error: 'Invalid guess',
      });

      // Proves the room/process survived: a well-typed guess from the same
      // player is still accepted afterward (no further rejection queued
      // for the malformed-length case, since 12345 has fewer digits than
      // most target words but that's incidental — the point is no crash).
      client.send('guess', { guess: 'abrir' });
      await nextMessage(client, 'guess_submitted');
      expect(pendingMessages(client, ACTION_REJECTED)).toEqual([]);

      client.leave();
    });

    it('ends the race once every real player is exhausted, with a spectator connected throughout', async () => {
      // Direct, end-to-end companion to the "acks a spectator" test above:
      // that test proves the spectator was never enrolled (their guess is
      // rejected with "Player not in room"), which is strong indirect
      // evidence addPlayer() was skipped for them — but it never actually
      // drives WordleRaceEngine.isGameOver() to true, so it doesn't prove
      // the spectator's presence is harmless to the game actually
      // concluding. This test does: it fills all 8 player seats, connects
      // a 9th (spectator) client, then exhausts every real player's
      // MAX_ATTEMPTS (6, per WordleRaceEngine.ts) with 6 distinct
      // known-valid, off-target guesses each, and asserts a `game_ended`
      // broadcast still reaches the spectator. Solving instead of
      // exhausting isn't used to reach the terminal state — getGameState()
      // never exposes the target word, only its length — but a guess
      // accidentally matching the (randomly picked) target word is still
      // fine: `solved` is just as terminal to isGameOver() as `exhausted`.
      const roomId = 'ROOM11e';
      const { key, token: tokenA } = wordleRaceCreds('user-a', roomId);
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'wordle-race',
      });
      const players = [
        await colyseus.connectTo(room, { token: tokenA, roomKey: key }),
      ];
      for (let i = 1; i < 8; i++) {
        players.push(
          await colyseus.connectTo(room, {
            token: wordleRaceCreds(`user-${i}`, roomId).token,
            roomKey: key,
          }),
        );
      }
      const spectator = await colyseus.connectTo(room, {
        token: wordleRaceCreds('user-spectator', roomId).token,
        roomKey: key,
      });
      await room.waitForNextPatch();

      // Five-letter words confirmed to resolve via resolveCanonical() in
      // the validation bank (valid-guesses.txt) — distinct per player, so
      // none trips the "Already guessed this word" rejection that would
      // otherwise skip incrementing `attempts`. Sent in two batches of 3
      // per player with a pause in between: the adapter's own `guess`
      // handler is rate-limited to GUESS_RATE_LIMIT_MAX (3) per
      // GUESS_RATE_LIMIT_WINDOW_MS (1000) — sending all 6 back-to-back
      // would silently drop the last 3 rather than incrementing attempts.
      const guesses = ['abrir', 'acaso', 'aceno', 'aceso', 'aceto', 'achar'];
      for (const player of players) {
        for (const guess of guesses.slice(0, 3)) {
          player.send('guess', { guess });
          await room.waitForNextPatch();
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 1100));
      for (const player of players) {
        for (const guess of guesses.slice(3)) {
          player.send('guess', { guess });
          await room.waitForNextPatch();
        }
      }

      const ended = await nextMessage<{
        results: { userId: string; position: number; solved: boolean }[];
      }>(spectator, 'game_ended');
      expect(ended.results.map((r) => r.userId).sort()).toEqual(
        players.map((_, i) => (i === 0 ? 'user-a' : `user-${i}`)).sort(),
      );
      // The spectator was never enrolled, so they must be absent from the
      // final results even though they were connected the whole time.
      expect(ended.results.some((r) => r.userId === 'user-spectator')).toBe(
        false,
      );

      for (const c of players) c.leave();
      spectator.leave();
    }, 20000);
  });

  describe('Wordle', () => {
    function wordleCreds(
      userId: string,
      roomId: string,
      guildId = 'guild-1',
      mode: 'single' | 'multi' = 'multi',
    ) {
      const key = roomKey({
        instanceId: 'inst-1',
        game: 'wordle',
        mode,
        userId,
        roomId,
      });
      const token = mintWsSessionToken({
        userId,
        instanceId: 'inst-1',
        guildId,
        mode,
        game: 'wordle',
        guildMembershipVerified: true,
        roomId,
      });
      return { key, token };
    }

    it('seats a player into a wordle room and returns the daily word length on init', async () => {
      const { key, token } = wordleCreds(
        'user-a',
        'ROOM12',
        'guild-wordle-init',
      );
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'wordle',
      });
      const client = await colyseus.connectTo(room, { token, roomKey: key });
      const messages = [await nextMessage(client, 'init')];
      expect(messages[0]).toHaveProperty('wordLength');
      expect(
        (messages[0] as { wordLength: number }).wordLength,
      ).toBeGreaterThanOrEqual(5);

      client.leave();
    });

    it('rejects a non-string guess payload instead of throwing inside the service', async () => {
      // WordleService.submitGuess() -> resolveCanonical() calls
      // `guess.trim().toLowerCase()` unconditionally, so a non-string
      // `guess` reaching it (a number or object survives the adapter's
      // `?? ''`, which only replaces null/undefined) would throw a
      // TypeError instead of returning a clean rejection. The adapter must
      // guard with a `typeof` check before calling submitGuess.
      const { key, token } = wordleCreds(
        'user-a',
        'ROOM12b',
        'guild-wordle-badguess',
      );
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'wordle',
      });
      const client = await colyseus.connectTo(room, { token, roomKey: key });
      await room.waitForNextPatch();

      client.send('guess', { guess: 12345 });
      expect(
        await nextMessage<{ message: string }>(client, 'guess_error'),
      ).toEqual({
        message: 'Invalid guess',
      });

      client.leave();
    });

    it('acks the 65th connected client as a non-player with a default init instead of silence', async () => {
      // maxPlayers: 64 makes a direct 65-client join into wordle unlikely
      // in practice, but it's genuinely reachable without any simultaneity:
      // MatchRoom.switchGame() re-seats every currently-connected client
      // (assignSeat() runs fresh for each, comparing the live player count
      // against the *new* adapter's maxPlayers) whenever a room switches
      // into wordle — a room that organically accumulated 65+ clients
      // under a different, uncapped game would produce exactly this
      // non-player seat on switch. WordleService has no player-
      // registration concept to skip for a spectator (confirmed in this
      // task's investigation), so onJoin now sends the same `init` shape a
      // real player gets, with safe defaults, instead of nothing at all.
      const roomId = 'ROOM12c';
      const guildId = 'guild-wordle-overflow';
      const { key, token: firstToken } = wordleCreds('user-0', roomId, guildId);
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'wordle',
      });

      const clients = [
        await colyseus.connectTo(room, { token: firstToken, roomKey: key }),
      ];
      for (let i = 1; i < 64; i++) {
        clients.push(
          await colyseus.connectTo(room, {
            token: wordleCreds(`user-${i}`, roomId, guildId).token,
            roomKey: key,
          }),
        );
      }

      const spectatorToken = wordleCreds(
        'user-spectator',
        roomId,
        guildId,
      ).token;
      const spectator = await colyseus.connectTo(room, {
        token: spectatorToken,
        roomKey: key,
      });

      const initMessages = [await nextMessage(spectator, 'init')];
      expect(initMessages[0]).toMatchObject({
        wordLength: expect.any(Number),
        guesses: [],
        solved: false,
        attempts: 0,
        achievementOverview: {
          achievements: expect.any(Array),
          stats: {
            played: 0,
            wins: 0,
            winRate: 0,
            currentStreak: 0,
            bestStreak: 0,
            distribution: [0, 0, 0, 0, 0, 0, 0, 0],
          },
        },
      });

      for (const c of clients) c.leave();
      spectator.leave();
    }, 30000);
  });

  describe('Word Search Race', () => {
    function wordSearchRaceCreds(
      userId: string,
      roomId: string,
      mode: 'single' | 'multi' = 'multi',
    ) {
      const key = roomKey({
        instanceId: 'inst-1',
        game: 'word-search-race',
        mode,
        userId,
        roomId,
      });
      const token = mintWsSessionToken({
        userId,
        instanceId: 'inst-1',
        guildId: 'guild-1',
        mode,
        game: 'word-search-race',
        roomId,
      });
      return { key, token };
    }

    it('seats a player into a word-search-race room and returns the grid on init', async () => {
      const { key, token } = wordSearchRaceCreds('user-a', 'ROOM13');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'word-search-race',
      });
      const client = await colyseus.connectTo(room, { token, roomKey: key });
      const messages = [await nextMessage(client, 'init')];
      expect(messages[0]).toHaveProperty('grid');

      client.leave();
    });

    it('acks a spectator joiner with the shared public state without enrolling them as a racer', async () => {
      // WordSearchRaceSession.addPlayer() has no seat-capacity check of its
      // own — unconditionally pushed onto `this.players`, which
      // `recordResult()` iterates for gamification scoring at game end and
      // which the empty-room grace timer relies on staying accurate. So a
      // non-player seat here must never reach addPlayer(). Proven below:
      // filling all 8 player seats, then a 9th joiner is seated as a
      // spectator and their `select` is rejected with 'Player not in room'
      // rather than being accepted.
      const roomId = 'ROOM13b';
      const { key, token: tokenA } = wordSearchRaceCreds('user-a', roomId);
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'word-search-race',
      });

      const clients = [
        await colyseus.connectTo(room, { token: tokenA, roomKey: key }),
      ];
      for (let i = 1; i < 8; i++) {
        clients.push(
          await colyseus.connectTo(room, {
            token: wordSearchRaceCreds(`user-${i}`, roomId).token,
            roomKey: key,
          }),
        );
      }

      const spectator = await colyseus.connectTo(room, {
        token: wordSearchRaceCreds('user-spectator', roomId).token,
        roomKey: key,
      });

      const initMessages = [await nextMessage(spectator, 'init')];
      expect(initMessages[0]).toHaveProperty('grid');

      spectator.send('select', {
        start: { row: 0, col: 0 },
        end: { row: 0, col: 1 },
      });
      expect(
        await nextMessage<{ message: string }>(spectator, 'select_error'),
      ).toEqual({
        message: 'Player not in room',
      });

      for (const c of clients) c.leave();
      spectator.leave();
    }, 30000);

    it('rejects a malformed select payload instead of throwing inside the engine', async () => {
      const { key, token } = wordSearchRaceCreds('user-a', 'ROOM13c');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'word-search-race',
      });
      const client = await colyseus.connectTo(room, { token, roomKey: key });
      await room.waitForNextPatch();

      client.send('select', {
        start: { row: 'a', col: 0 },
        end: { row: 0, col: 1 },
      });
      expect(
        await nextMessage<{ message: string }>(client, 'select_error'),
      ).toEqual({
        message: 'Invalid selection',
      });

      client.leave();
    });
  });
});
