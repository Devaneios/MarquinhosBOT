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

describe('MatchRoom game adapters', () => {
  describe('Connect Four', () => {
    function connectFourCreds(userId: string, roomId: string) {
      const key = roomKey({
        instanceId: 'inst-1',
        game: 'connect-four',
        mode: 'multi',
        userId,
        roomId,
      });
      const token = mintWsSessionToken({
        userId,
        instanceId: 'inst-1',
        guildId: 'guild-1',
        mode: 'multi',
        game: 'connect-four',
        roomId,
      });
      return { key, token };
    }

    // p1 (user-a) wins with a vertical line in column 0; p2 (user-b) drops
    // into column 1 between each of user-a's moves so it never blocks.
    async function playP1WinsColumnZero(
      room: Awaited<ReturnType<ColyseusTestServer['createRoom']>>,
      clientA: Awaited<ReturnType<ColyseusTestServer['connectTo']>>,
      clientB: Awaited<ReturnType<ColyseusTestServer['connectTo']>>,
    ) {
      clientA.send('drop', { col: 0 });
      await room.waitForNextPatch();
      clientB.send('drop', { col: 1 });
      await room.waitForNextPatch();
      clientA.send('drop', { col: 0 });
      await room.waitForNextPatch();
      clientB.send('drop', { col: 1 });
      await room.waitForNextPatch();
      clientA.send('drop', { col: 0 });
      await room.waitForNextPatch();
      clientB.send('drop', { col: 1 });
      await room.waitForNextPatch();
      clientA.send('drop', { col: 0 }); // p1 completes a vertical line in col 0
      await room.waitForNextPatch();
    }

    it('sends init with a null disc to a spectator/queued joiner', async () => {
      const key = roomKey({
        instanceId: 'inst-1',
        game: 'connect-four',
        mode: 'multi',
        userId: 'user-a',
        roomId: 'ROOM50',
      });
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'connect-four',
      });
      const clientA = await colyseus.connectTo(room, {
        token: connectFourCreds('user-a', 'ROOM50').token,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: connectFourCreds('user-b', 'ROOM50').token,
        roomKey: key,
      });

      const clientC = await colyseus.connectTo(room, {
        token: connectFourCreds('user-c', 'ROOM50').token,
        roomKey: key,
      });
      const payload = await nextMessage<{ disc: string | null }>(
        clientC,
        'init',
      );
      expect(payload.disc).toBeNull();

      clientA.leave();
      clientB.leave();
      clientC.leave();
    });

    it("promotes the queue head into the departing player's vacated seat on an explicit 'leave'", async () => {
      const key = roomKey({
        instanceId: 'inst-1',
        game: 'connect-four',
        mode: 'multi',
        userId: 'user-a',
        roomId: 'ROOM51',
      });
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'connect-four',
        queueEnabled: false,
      });
      const clientA = await colyseus.connectTo(room, {
        token: connectFourCreds('user-a', 'ROOM51').token,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: connectFourCreds('user-b', 'ROOM51').token,
        roomKey: key,
      });

      await playP1WinsColumnZero(room, clientA, clientB);

      clientA.send('toggle_queue', { enabled: true });
      await room.waitForNextPatch();

      const clientC = await colyseus.connectTo(room, {
        token: connectFourCreds('user-c', 'ROOM51').token,
        roomKey: key,
      });

      // user-b (the loser) sends the application-level 'leave' message
      // rather than closing the socket — this is the exact wiring the
      // ConnectFourAdapter was missing.
      clientB.send('leave');
      await room.waitForNextPatch();

      const roomInternals = room as unknown as {
        members: Array<{ userId: string; role: string }>;
      };
      expect(
        roomInternals.members.find((m) => m.userId === 'user-b'),
      ).toBeUndefined();
      expect(
        roomInternals.members.find((m) => m.userId === 'user-c')?.role,
      ).toBe('player');
      const init = await nextMessage<{ disc: string | null }>(
        clientC,
        'init',
        (m) => m.disc !== null,
      );
      expect(init.disc).toBe('p2');

      clientA.leave();
      clientC.leave();
    });
  });

  describe('Cards', () => {
    // Unlike every other adapter tested above, 'cards' requires a ruleset to
    // resolve its GameDefinition inside setup() — which loadSession() calls
    // synchronously from onCreate(). So, unlike the other games' `{ roomKey,
    // game }`-only room creation, the creating client's token (carrying the
    // ruleset) must be supplied to createRoom() itself, not just to the
    // later connectTo() calls.
    function cardsCreds(userId: string, roomId: string, ruleset: string) {
      const key = roomKey({
        instanceId: 'inst-1',
        game: 'cards',
        mode: 'multi',
        userId,
        roomId,
        ruleset,
      });
      const token = mintWsSessionToken({
        userId,
        instanceId: 'inst-1',
        guildId: 'guild-1',
        mode: 'multi',
        game: 'cards',
        roomId,
        ruleset,
      });
      return { key, token };
    }

    it('sends init with a seatIndex when a player joins a truco table', async () => {
      const { key, token } = cardsCreds('user-a', 'ROOM60', 'truco');
      const room = await colyseus.createRoom('match', { roomKey: key, token });
      const client = await colyseus.connectTo(room, { token, roomKey: key });

      const payload = await nextMessage<{ seatIndex: number | null }>(
        client,
        'init',
      );
      expect(payload.seatIndex).toBe(0);

      client.leave();
    });

    it("caps seats at the resolved ruleset's own seat count, not a hardcoded value", async () => {
      // truco-1v1 seats only 2 players; a 3rd joiner must become a spectator.
      // If maxPlayers were the adapter's static hardcoded value (4, matching
      // standard truco) instead of this ruleset's own definition.maxPlayers
      // (2), this 3rd joiner would incorrectly be seated as a player.
      const oneVOneKey = cardsCreds('user-a', 'ROOM61', 'truco-1v1').key;
      const oneVOneRoom = await colyseus.createRoom('match', {
        roomKey: oneVOneKey,
        token: cardsCreds('user-a', 'ROOM61', 'truco-1v1').token,
      });
      const oneVOneA = await colyseus.connectTo(oneVOneRoom, {
        token: cardsCreds('user-a', 'ROOM61', 'truco-1v1').token,
        roomKey: oneVOneKey,
      });
      const oneVOneB = await colyseus.connectTo(oneVOneRoom, {
        token: cardsCreds('user-b', 'ROOM61', 'truco-1v1').token,
        roomKey: oneVOneKey,
      });
      const oneVOneC = await colyseus.connectTo(oneVOneRoom, {
        token: cardsCreds('user-c', 'ROOM61', 'truco-1v1').token,
        roomKey: oneVOneKey,
      });
      const oneVOneCInit = await nextMessage<{ seatIndex: number | null }>(
        oneVOneC,
        'init',
      );
      expect(oneVOneCInit.seatIndex).toBeNull();
      // The seatIndex above comes from CardTableSession's own per-ruleset
      // cap (definition.maxPlayers), independent of MatchRoom's seat
      // assignment — so it alone wouldn't catch MatchRoom assigning this
      // joiner the 'player' role by mistake. Assert MatchRoom's own
      // bookkeeping directly: this is what `this.maxPlayers` (the
      // setup()-returned per-instance override) actually drives.
      const oneVOneInternals = oneVOneRoom as unknown as {
        members: Array<{ userId: string; role: string }>;
      };
      expect(
        oneVOneInternals.members.find((m) => m.userId === 'user-c')?.role,
      ).toBe('spectator');

      // A standard truco table (4 seats) must NOT inherit that 2-seat cap —
      // a 3rd joiner there is still a real seated player.
      const trucoKey = cardsCreds('user-a', 'ROOM62', 'truco').key;
      const trucoRoom = await colyseus.createRoom('match', {
        roomKey: trucoKey,
        token: cardsCreds('user-a', 'ROOM62', 'truco').token,
      });
      const trucoA = await colyseus.connectTo(trucoRoom, {
        token: cardsCreds('user-a', 'ROOM62', 'truco').token,
        roomKey: trucoKey,
      });
      const trucoB = await colyseus.connectTo(trucoRoom, {
        token: cardsCreds('user-b', 'ROOM62', 'truco').token,
        roomKey: trucoKey,
      });
      const trucoC = await colyseus.connectTo(trucoRoom, {
        token: cardsCreds('user-c', 'ROOM62', 'truco').token,
        roomKey: trucoKey,
      });
      const trucoCInit = await nextMessage<{ seatIndex: number | null }>(
        trucoC,
        'init',
      );
      expect(trucoCInit.seatIndex).toBe(2);
      const trucoInternals = trucoRoom as unknown as {
        members: Array<{ userId: string; role: string }>;
      };
      expect(
        trucoInternals.members.find((m) => m.userId === 'user-c')?.role,
      ).toBe('player');

      oneVOneA.leave();
      oneVOneB.leave();
      oneVOneC.leave();
      trucoA.leave();
      trucoB.leave();
      trucoC.leave();
    });

    it('actually registers a spectator with the session, not just an ack — they receive ongoing state', async () => {
      // A regression test for onJoin's non-player branch: sending the
      // `init` ack alone, without also calling `session.addPlayer` (which
      // CardTableSession internally routes to addSpectator for a seatless
      // joiner), leaves the spectator acked but never registered — no
      // snapshot now, and never included in a future broadcastMaskedState().
      const { key, token: hostToken } = cardsCreds(
        'user-a',
        'ROOM63',
        'truco-1v1',
      );
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        token: hostToken,
      });
      const clientA = await colyseus.connectTo(room, {
        token: hostToken,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: cardsCreds('user-b', 'ROOM63', 'truco-1v1').token,
        roomKey: key,
      });

      const watcher = await colyseus.connectTo(room, {
        token: cardsCreds('user-c', 'ROOM63', 'truco-1v1').token,
        roomKey: key,
      });
      const state = await nextMessage(watcher, 'state');

      expect(state).toBeDefined();

      clientA.leave();
      clientB.leave();
      watcher.leave();
    });
  });

  describe('Dominoes', () => {
    function dominoesCreds(
      userId: string,
      roomId: string,
      mode: 'single' | 'multi' = 'multi',
    ) {
      const key = roomKey({
        instanceId: 'inst-1',
        game: 'dominoes-block',
        mode,
        userId,
        roomId,
      });
      const token = mintWsSessionToken({
        userId,
        instanceId: 'inst-1',
        guildId: 'guild-1',
        mode,
        game: 'dominoes-block',
        roomId,
      });
      return { key, token };
    }

    it('seats a single-mode joiner and starts a bot match without error', async () => {
      const { key, token } = dominoesCreds('user-a', 'ROOM05', 'single');
      const room = await colyseus.createRoom('match', { roomKey: key, token });
      const client = await colyseus.connectTo(room, { token, roomKey: key });

      expect(await nextMessage(client, 'state')).toBeDefined();

      client.leave();
    });

    it('actually registers a spectator with the session, not just an ack — they receive ongoing state', async () => {
      // Mirrors the Cards/CardTableSession regression test: onJoin's
      // non-player branch must not just ack-and-return. DominoesSession's
      // addPlayer() internally routes a seatless caller to addSpectator()
      // (the same pattern as CardTableSession), so calling it for a
      // spectator is what actually gets them a snapshot now and every
      // future broadcastState() — an ack alone leaves them acked but never
      // registered.
      const { key, token: hostToken } = dominoesCreds('user-a', 'ROOM64');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        token: hostToken,
      });
      const clientA = await colyseus.connectTo(room, {
        token: hostToken,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: dominoesCreds('user-b', 'ROOM64').token,
        roomKey: key,
      });

      const watcher = await colyseus.connectTo(room, {
        token: dominoesCreds('user-c', 'ROOM64').token,
        roomKey: key,
      });
      const state = await nextMessage(watcher, 'state');

      expect(state).toBeDefined();

      clientA.leave();
      clientB.leave();
      watcher.leave();
    });
  });

  describe('Minesweeper', () => {
    function minesweeperCreds(userId: string, roomId: string) {
      const key = roomKey({
        instanceId: 'inst-1',
        game: 'minesweeper-versus',
        mode: 'multi',
        userId,
        roomId,
      });
      const token = mintWsSessionToken({
        userId,
        instanceId: 'inst-1',
        guildId: 'guild-1',
        mode: 'multi',
        game: 'minesweeper-versus',
        roomId,
      });
      return { key, token };
    }

    it('seats a player into a minesweeper-versus room and returns the board on init', async () => {
      const { key, token } = minesweeperCreds('user-a', 'ROOM06');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'minesweeper-versus',
      });
      const client = await colyseus.connectTo(room, { token, roomKey: key });
      const messages = [await nextMessage(client, 'init')];
      expect((messages[0] as { grid: unknown }).grid).toBeTruthy();

      client.leave();
    });

    it('sends the board snapshot to a spectator/queued joiner without granting them reveal permission', async () => {
      // Unlike CardTableSession/DominoesSession, MinesweeperSession.addPlayer()
      // has no internal seat-capacity check or spectator routing — it
      // unconditionally pushes onto `this.players`, which is exactly what
      // `reveal()` checks to authorize a tile click and what
      // `recordResult()` uses for gamification scoring. Calling it for a
      // non-player seat would silently let a spectator reveal tiles and be
      // scored, so onJoin must only send the one-time init ack for them.
      const { key, token: tokenA } = minesweeperCreds('user-a', 'ROOM06b');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'minesweeper-versus',
      });
      const clientA = await colyseus.connectTo(room, {
        token: tokenA,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: minesweeperCreds('user-b', 'ROOM06b').token,
        roomKey: key,
      });
      const clientC = await colyseus.connectTo(room, {
        token: minesweeperCreds('user-c', 'ROOM06b').token,
        roomKey: key,
      });

      const messages = [await nextMessage(clientC, 'init')];
      expect((messages[0] as { grid: unknown }).grid).toBeTruthy();

      clientC.send('reveal', { x: 0, y: 0 });
      expect(
        await nextMessage<{ message: string }>(clientC, 'reveal_error'),
      ).toEqual({
        message: 'not_in_session',
      });

      clientA.leave();
      clientB.leave();
      clientC.leave();
    });

    it('delivers a live reveal broadcast to a spectator after a player reveals a tile — no separate spectator broadcast path needed', async () => {
      // Same finding as Word Chain above: minesweeperAdapter.ts's
      // broadcaster is wired to ctx.broadcast() (Colyseus's room-wide
      // Room.broadcast()), which already reaches every connected client —
      // spectators included — with no extra code. The plan's Task 25
      // assumed a CardTableSession-style addSpectator()/masked-broadcast
      // extension was needed; it isn't, because Minesweeper never masks
      // per-viewer the way Battleship does (its board is public to
      // everyone once revealed).
      const { key, token: tokenA } = minesweeperCreds('user-a', 'ROOM06c');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'minesweeper-versus',
      });
      const clientA = await colyseus.connectTo(room, {
        token: tokenA,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: minesweeperCreds('user-b', 'ROOM06c').token,
        roomKey: key,
      });
      const clientC = await colyseus.connectTo(room, {
        token: minesweeperCreds('user-c', 'ROOM06c').token,
        roomKey: key,
      });
      await room.waitForNextPatch();

      clientA.send('reveal', { x: 0, y: 0 });
      const reveal = await nextMessage<{ userId: string }>(clientC, 'reveal');

      expect(reveal.userId).toBe('user-a');

      clientA.leave();
      clientB.leave();
      clientC.leave();
    });
  });

  describe('Snake', () => {
    function snakeCreds(
      userId: string,
      roomId: string,
      mode: 'single' | 'multi' = 'multi',
    ) {
      const key = roomKey({
        instanceId: 'inst-1',
        game: 'snake-game',
        mode,
        userId,
        roomId,
      });
      const token = mintWsSessionToken({
        userId,
        instanceId: 'inst-1',
        guildId: 'guild-1',
        mode,
        game: 'snake-game',
        roomId,
      });
      return { key, token };
    }

    it('seats a player into a snake-game room and returns their playerId on init', async () => {
      const { key, token } = snakeCreds('user-a', 'ROOM07');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'snake-game',
      });
      const client = await colyseus.connectTo(room, { token, roomKey: key });
      const messages = [await nextMessage(client, 'init')];
      expect((messages[0] as { playerId: unknown }).playerId).toBeTruthy();

      client.leave();
    });

    it('registers a spectator with the session (init ack has playerId: null) without granting them snake control', async () => {
      // SnakeSession.addPlayer() carries its own capacity check
      // (`this.players.length >= 2`) independent of MatchRoom's own seat
      // bookkeeping. MatchRoom.assignSeat() only ever hands out 'spectator'
      // once 2 members already hold 'player' — so by the time a spectator's
      // onJoin runs, SnakeSession.players is already full and addPlayer()
      // returns null without pushing an entry or calling engine.addSnake().
      // That makes it safe to call unconditionally (the CardTable/Dominoes
      // pattern), unlike MinesweeperSession, which has no such capacity
      // check and would let a spectator's addPlayer call actually enroll
      // them as a real participant. Proven below: a spectator's `input`
      // never adds a 3rd key to the engine state's `snakes` map, and does
      // not error.
      const { key, token: tokenA } = snakeCreds('user-a', 'ROOM07b');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'snake-game',
      });
      const clientA = await colyseus.connectTo(room, {
        token: tokenA,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: snakeCreds('user-b', 'ROOM07b').token,
        roomKey: key,
      });
      const clientC = await colyseus.connectTo(room, {
        token: snakeCreds('user-c', 'ROOM07b').token,
        roomKey: key,
      });

      const initMessages = [await nextMessage(clientC, 'init')];
      expect((initMessages[0] as { playerId: unknown }).playerId).toBeNull();

      type SnakeStateMessage = {
        state: { snakes: Record<string, unknown> };
      };
      drainMessages(clientC, 'state');
      clientC.send('input', { direction: 'up' });
      await nextMessage<SnakeStateMessage>(clientC, 'state');
      const lastState = (await nextMessage<SnakeStateMessage>(clientC, 'state'))
        .state;

      expect(Object.keys(lastState.snakes).sort()).toEqual([
        'player1',
        'player2',
      ]);

      clientA.leave();
      clientB.leave();
      clientC.leave();
    });

    it('rejects a malformed direction instead of forwarding it into the engine', async () => {
      // Regression test: SnakeSession.handleInput() forwards whatever
      // string it's given straight into SnakeEngine.setDirection() ->
      // movePoint()'s `directionMap[direction]` lookup, which runs inside
      // the session's own `setInterval` tick loop on the *next* tick — not
      // inside this message handler's call stack, so no per-message
      // try/catch here would ever catch it. An invalid key makes
      // `directionMap[direction]` `undefined`, and the next line's
      // `delta.dx` throws — with nothing upstream to catch it, this used to
      // crash the whole process for any connected client (player, not just
      // spectator) sending a bogus `direction`. The adapter must reject an
      // invalid direction before it ever reaches `session.handleInput`.
      const { key, token: tokenA } = snakeCreds('user-a', 'ROOM07c');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'snake-game',
      });
      const clientA = await colyseus.connectTo(room, {
        token: tokenA,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: snakeCreds('user-b', 'ROOM07c').token,
        roomKey: key,
      });
      await room.waitForNextPatch();

      clientA.send('input', { direction: 'garbage' });
      clientA.send('input', {});
      const errors = [
        await nextMessage(clientA, 'input_error'),
        await nextMessage(clientA, 'input_error'),
      ];

      expect(errors).toEqual([
        { message: 'Invalid direction' },
        { message: 'Invalid direction' },
      ]);

      // Proves the room/session survived: a state broadcast still arrives
      // after the malformed messages, and both snakes are still present.
      drainMessages(clientA, 'state');
      const lastState = (
        await nextMessage<{ state: { snakes: Record<string, unknown> } }>(
          clientA,
          'state',
        )
      ).state;

      expect(Object.keys(lastState.snakes).sort()).toEqual([
        'player1',
        'player2',
      ]);

      clientA.leave();
      clientB.leave();
    });
  });

  describe('Tower Unstable', () => {
    function towerCreds(
      userId: string,
      roomId: string,
      mode: 'single' | 'multi' = 'multi',
    ) {
      const key = roomKey({
        instanceId: 'inst-1',
        game: 'tower-unstable',
        mode,
        userId,
        roomId,
      });
      const token = mintWsSessionToken({
        userId,
        instanceId: 'inst-1',
        guildId: 'guild-1',
        mode,
        game: 'tower-unstable',
        roomId,
      });
      return { key, token };
    }

    it('seats a player into a tower-unstable room and returns state on init', async () => {
      const { key, token } = towerCreds('user-a', 'ROOM08');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'tower-unstable',
      });
      const client = await colyseus.connectTo(room, { token, roomKey: key });
      const messages = [await nextMessage(client, 'init')];
      expect((messages[0] as { joined: unknown }).joined).toBe(true);

      client.leave();
    });

    it('registers a spectator with the session (init ack has joined: false) without granting them a seat', async () => {
      // TowerSession.addPlayer() carries its own capacity check
      // (`this.players.length >= MAX_PLAYERS`), independent of MatchRoom's
      // own seat bookkeeping. MatchRoom.assignSeat() only ever hands out a
      // non-'player' role once 2 members already hold 'player' — so by the
      // time a spectator's onJoin runs, TowerSession.players is already
      // full and addPlayer() returns false without pushing an entry. That
      // makes it safe to call unconditionally (the Snake/CardTable/Dominoes
      // pattern), unlike MinesweeperSession, which has no such capacity
      // check. Proven below: the spectator's init ack reports
      // `joined: false`, and the engine's turnOrder still lists only the 2
      // real players.
      const { key, token: tokenA } = towerCreds('user-a', 'ROOM08b');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'tower-unstable',
      });
      const clientA = await colyseus.connectTo(room, {
        token: tokenA,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: towerCreds('user-b', 'ROOM08b').token,
        roomKey: key,
      });
      const clientC = await colyseus.connectTo(room, {
        token: towerCreds('user-c', 'ROOM08b').token,
        roomKey: key,
      });

      const initMessages = [await nextMessage(clientC, 'init')];
      const ack = initMessages[0] as {
        joined: unknown;
        state: { turnOrder: string[] } | null;
      };
      expect(ack.joined).toBe(false);
      expect(ack.state?.turnOrder.sort()).toEqual(['user-a', 'user-b']);

      clientA.leave();
      clientB.leave();
      clientC.leave();
    });

    it('rejects a non-integer pull payload instead of forwarding it into the engine', async () => {
      // Regression guard: TowerEngine.pull()'s bounds checks are plain `<`
      // comparisons, which a non-numeric value coerces past harmlessly, but
      // a well-typed non-integer number (e.g. `level: 3.5`) sails through
      // them and then indexes `this.levels[level]` with a non-canonical
      // key, which returns `undefined` — the next `.blocks` access throws a
      // TypeError with nothing upstream to catch it, crashing the whole
      // process. The adapter must reject malformed coordinates before they
      // ever reach `session.handlePull`.
      const { key, token: tokenA } = towerCreds('user-a', 'ROOM08c');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'tower-unstable',
      });
      const clientA = await colyseus.connectTo(room, {
        token: tokenA,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: towerCreds('user-b', 'ROOM08c').token,
        roomKey: key,
      });
      await room.waitForNextPatch();

      clientA.send('pull', { level: 3.5, position: 0 });
      clientA.send('pull', { level: 'not-a-number', position: 0 });
      clientA.send('pull', {});
      const errors = [
        await nextMessage<{ error: string }>(clientA, ACTION_REJECTED),
        await nextMessage<{ error: string }>(clientA, ACTION_REJECTED),
        await nextMessage<{ error: string }>(clientA, ACTION_REJECTED),
      ];

      expect(errors[0]!.error).toBe('Invalid pull coordinates');

      // Proves the room/session survived: a fresh client can still connect
      // and get seated as a spectator.
      const clientD = await colyseus.connectTo(room, {
        token: towerCreds('user-d', 'ROOM08c').token,
        roomKey: key,
      });
      const initMessage = await clientD.waitForMessage('init');
      expect(initMessage).toBeDefined();

      clientA.leave();
      clientB.leave();
      clientD.leave();
    });
  });

  describe('Trivia Quiz', () => {
    function triviaCreds(
      userId: string,
      roomId: string,
      mode: 'single' | 'multi' = 'multi',
    ) {
      const key = roomKey({
        instanceId: 'inst-1',
        game: 'trivia-quiz',
        mode,
        userId,
        roomId,
      });
      const token = mintWsSessionToken({
        userId,
        instanceId: 'inst-1',
        guildId: 'guild-1',
        mode,
        game: 'trivia-quiz',
        roomId,
      });
      return { key, token };
    }

    it('seats a player into a trivia-quiz room and returns playerScores/leaderboard on init', async () => {
      const { key, token } = triviaCreds('user-a', 'ROOM09');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'trivia-quiz',
      });
      const client = await colyseus.connectTo(room, { token, roomKey: key });
      const messages = [await nextMessage(client, 'init')];
      const ack = messages[0] as {
        playerScores: unknown[];
        leaderboard: unknown[];
      };
      expect(ack.playerScores).toBeDefined();
      expect(ack.leaderboard).toBeDefined();

      client.leave();
    });

    it('acks a spectator with playerScores/leaderboard without enrolling them as a scoring player', async () => {
      // TriviaQuizSession.addPlayer() has no seat-capacity check matching
      // MatchRoom's `maxPlayers: 2` gate — its own internal cap is 8 (see
      // TriviaQuizEngine.addPlayer()'s `this.state.players.size >= 8`), and
      // it unconditionally registers whatever userId it's given with the
      // engine (scored, included in playerScores/leaderboard). That's the
      // same unsafe-to-call-unconditionally shape as MinesweeperSession,
      // not Snake/Tower/CardTable/Dominoes (whose internal cap equals
      // maxPlayers, making a spectator's addPlayer call a guaranteed
      // no-op). So a 3rd joiner here must never reach addPlayer() at all.
      const { key, token: tokenA } = triviaCreds('user-a', 'ROOM09b');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'trivia-quiz',
      });
      const clientA = await colyseus.connectTo(room, {
        token: tokenA,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: triviaCreds('user-b', 'ROOM09b').token,
        roomKey: key,
      });
      const clientC = await colyseus.connectTo(room, {
        token: triviaCreds('user-c', 'ROOM09b').token,
        roomKey: key,
      });

      const initMessages = [await nextMessage(clientC, 'init')];
      const ack = initMessages[0] as {
        playerScores: { userId: string }[];
        leaderboard: { userId: string }[];
      };
      expect(ack.playerScores.map((p) => p.userId).sort()).toEqual([
        'user-a',
        'user-b',
      ]);
      expect(ack.leaderboard.map((p) => p.userId).sort()).toEqual([
        'user-a',
        'user-b',
      ]);

      clientA.leave();
      clientB.leave();
      clientC.leave();
    });

    it('delivers a live state_update broadcast to a spectator after a player answers — no separate spectator broadcast path needed', async () => {
      // Same finding as Word Chain/Minesweeper above: triviaQuizAdapter.ts's
      // broadcaster is wired to ctx.broadcast() (Colyseus's room-wide
      // Room.broadcast()), reaching every connected client including
      // spectators with no extra code. The plan's Task 27 assumed a new
      // spectator broadcast path was needed; it wasn't.
      const { key, token: tokenA } = triviaCreds('user-a', 'ROOM09d');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'trivia-quiz',
      });
      const clientA = await colyseus.connectTo(room, {
        token: tokenA,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: triviaCreds('user-b', 'ROOM09d').token,
        roomKey: key,
      });
      const clientC = await colyseus.connectTo(room, {
        token: triviaCreds('user-c', 'ROOM09d').token,
        roomKey: key,
      });
      await room.waitForNextPatch();

      clientA.send('answer', { answerIndex: 0 });

      expect(await nextMessage(clientC, 'state_update')).toBeDefined();

      clientA.leave();
      clientB.leave();
      clientC.leave();
    });

    it('advances the question when a leave message drops a player who never answered', async () => {
      // The `leave` message must reach TriviaQuizSession.leave (which
      // delegates to pauseForDisconnect). Without it, a player who
      // explicitly leaves mid-question still counts as "connected" for
      // checkAllAnswered()'s purposes, so the other player
      // answering alone can never advance the question — the room stalls
      // forever waiting on a player who said they were leaving.
      const { key, token: tokenA } = triviaCreds('user-a', 'ROOM09c');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'trivia-quiz',
      });
      const clientA = await colyseus.connectTo(room, {
        token: tokenA,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: triviaCreds('user-b', 'ROOM09c').token,
        roomKey: key,
      });
      await room.waitForNextPatch();

      const session = (
        room as unknown as {
          session: { players: { userId: string; connected: boolean }[] };
        }
      ).session;
      clientA.send('leave');
      await waitUntil(
        () =>
          session.players.find((p) => p.userId === 'user-a')?.connected ===
          false,
      );

      // q1's correctIndex is 1 ("Paris") per
      // src/services/activity/trivia-quiz/questions.ts.
      clientB.send('answer', { answerIndex: 1 });
      const advanced = await nextMessage<{ currentQuestionIndex: number }>(
        clientB,
        'state_update',
        (update) => update.currentQuestionIndex === 1,
      );

      expect(advanced.currentQuestionIndex).toBe(1);

      clientA.leave();
      clientB.leave();
    });

    it('does not crash on an out-of-range or non-integer answerIndex, and still accepts a later valid answer', async () => {
      // TriviaQuizEngine.submitAnswer() guards with a plain relational
      // bounds check (`answerIndex < 0 || answerIndex >= question.options
      // .length`) and never uses `answerIndex` to index an array — only in
      // `===` comparisons against `correctIndex` — so an out-of-range value
      // (e.g. 999) is safely rejected (`submitAnswer` returns false, no
      // state change) and a well-typed non-integer (e.g. 1.5) is safely
      // accepted as an incorrect answer (0 points), unlike the
      // Snake/TowerUnstable class of bug where a non-integer reached a raw
      // array index and threw. No adapter-level integer/range guard is
      // needed beyond the brief's `typeof`/`< 0` check.
      const { key, token: tokenA } = triviaCreds('user-a', 'ROOM09d');
      const room = await colyseus.createRoom('match', {
        roomKey: key,
        game: 'trivia-quiz',
      });
      const clientA = await colyseus.connectTo(room, {
        token: tokenA,
        roomKey: key,
      });
      const clientB = await colyseus.connectTo(room, {
        token: triviaCreds('user-b', 'ROOM09d').token,
        roomKey: key,
      });
      await room.waitForNextPatch();

      clientA.send('answer', { answerIndex: 999 });
      clientA.send('answer', { answerIndex: 1.5 });

      // Proves the room/process survived: a fresh client can still connect
      // and get seated as a spectator with a valid ack.
      const clientC = await colyseus.connectTo(room, {
        token: triviaCreds('user-c', 'ROOM09d').token,
        roomKey: key,
      });
      const init = await nextMessage(clientC, 'init');
      expect(init).toBeDefined();

      // Proves the malformed submissions above never consumed user-b's
      // answer slot for the question: user-b can still submit the correct
      // answer and score points for it.
      clientB.send('answer', { answerIndex: 1 });
      const scoreOf = (
        update: { playerScores: { userId: string; score: number }[] },
        userId: string,
      ) => update.playerScores.find((p) => p.userId === userId)?.score ?? 0;
      const update = await nextMessage<{
        playerScores: { userId: string; score: number }[];
      }>(clientA, 'state_update', (u) => scoreOf(u, 'user-b') > 0);
      expect(scoreOf(update, 'user-b')).toBeGreaterThan(0);

      clientA.leave();
      clientB.leave();
      clientC.leave();
    });
  });
});
