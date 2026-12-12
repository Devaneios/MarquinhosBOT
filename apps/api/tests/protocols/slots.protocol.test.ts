import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  spyOn,
} from 'bun:test';
import { createRealtimeTestDependencies } from '../helpers/realtimeTestDependencies';

const { createMatchRoom } = await import('../../src/realtime/MatchRoom');
const { bootColyseusTestServer, nextMessage, unparsedMessages } =
  await import('../helpers/colyseusTestServer');
const { mintWsSessionToken } = await import('../helpers/wsSessionTokens');
const { roomKey } = await import('modules/activity/room-key');
const slots = await import('@marquinhos/contracts/activity/games/slots');

type ColyseusTestServer = import('@colyseus/testing').ColyseusTestServer;
let colyseus: ColyseusTestServer;

const testRoomDependencies = createRealtimeTestDependencies();
const record = spyOn(testRoomDependencies.gamification, 'recordGameResult');
beforeAll(async () => {
  colyseus = await bootColyseusTestServer((server) => {
    server
      .define('match', createMatchRoom(testRoomDependencies))
      .filterBy(['roomKey']);
  });
});
afterEach(async () => {
  await colyseus.cleanup();
});
afterAll(async () => {
  await colyseus.shutdown();
});

function creds(userId: string) {
  const identity = {
    userId,
    instanceId: 'inst-1',
    guildId: 'guild-1',
    mode: 'single',
    guildMembershipVerified: true,
    game: 'slots',
  } as const;
  return { token: mintWsSessionToken(identity), roomKey: roomKey(identity) };
}

describe('private slots', () => {
  it('returns 489 stakes across the 512 equally likely outcomes', async () => {
    const { calculatePayout } =
      await import('@marquinhos/domain/games/casino/slots');
    let total = 0;
    for (const a of slots.symbols)
      for (const b of slots.symbols)
        for (const c of slots.symbols)
          total += calculatePayout([a, b, c]).multiplier;
    expect(total / slots.symbols.length ** 3).toBe(489 / 512);
  });

  it('rejects an unaffordable spin without advancing the match', async () => {
    const a = creds('low-balance');
    const room = await colyseus.createRoom('match', { ...a, game: 'slots' });
    const client = await colyseus.connectTo(room, a);
    const read = async () =>
      slots.stateSchema.parse(await nextMessage(client, 'slots_state'));
    expect((await read()).coins).toBe(100);
    await testRoomDependencies.gamification.settleWager(
      'low-balance',
      'guild-1',
      95,
      0,
    );
    client.send('slots_sync');
    expect((await read()).coins).toBe(5);
    client.send('slots_action', { kind: 'spin', bet: 10, version: 0 });
    expect((await read()).spins).toBe(0);
    expect(
      await nextMessage<{ error: string }>(client, 'action_rejected'),
    ).toEqual({
      error: 'Saldo insuficiente.',
    });
    client.send('slots_sync');
    expect(await read()).toMatchObject({ coins: 5, spins: 0, version: 0 });
  });

  it('validates bets, rejects replay and records a match once', async () => {
    const a = creds('user-a');
    const room = await colyseus.createRoom('match', { ...a, game: 'slots' });
    const client = await colyseus.connectTo(room, a);
    await expect(colyseus.connectTo(room, creds('user-b'))).rejects.toThrow();
    const read = async () =>
      slots.stateSchema.parse(await nextMessage(client, 'slots_state'));
    expect((await read()).spins).toBe(0);
    client.send('slots_action', { kind: 'spin', bet: 101, version: 0 });
    await nextMessage(client, 'action_rejected');
    const spin = { kind: 'spin', bet: 10, version: 0 };
    client.send('slots_action', spin);
    const first = await read();
    expect(first.coins).toBe(90 + first.total);
    expect(first.spins).toBe(1);
    expect(first.history).toEqual([first.last!]);
    expect(first.wagered).toBe(10);
    expect(first.best).toBe(first.total);
    expect(first.wins).toBe(Number(first.total > 0));
    client.send('slots_records_request');
    const records = slots.recordsSchema.parse(
      await nextMessage(client, 'slots_records'),
    );
    expect(records).toMatchObject({
      spins: 1,
      best: first.total,
      wagered: 10,
      prizes: first.total,
    });
    expect(records.top).toEqual(
      first.total ? [{ mine: true, prize: first.total }] : [],
    );
    const confirmed = { ...first, waitMs: expect.any(Number) };
    expect(first.total).toBe(10 * first.last!.multiplier);
    client.send('slots_action', spin);
    expect(await read()).toEqual(confirmed);
    client.reconnection.minUptime = 0;
    client.connection.close(4010);
    expect(await read()).toEqual(confirmed);
    client.send('slots_sync');
    expect(await read()).toEqual(confirmed);
    client.send('slots_action', { kind: 'stop', version: 1 });
    expect((await read()).finished).toBe(true);
    client.send('slots_action', { kind: 'stop', version: 2 });
    await read();
    expect(record).toHaveBeenCalledTimes(1);
    await record.mock.results[0]!.value;
    const stats = await testRoomDependencies.gamification.getUserGameStats(
      'user-a',
      'guild-1',
    );
    expect(stats.byGame).toContainEqual({
      game_type: 'slots',
      games_played: 1,
      wins: 1,
    });
    expect(record.mock.calls[0]![0]).toMatchObject({
      gameType: 'slots',
      guildId: 'guild-1',
      results: [{ userId: 'user-a', position: 1 }],
    });
    client.send('slots_action', { kind: 'restart', version: 2 });
    expect(await read()).toMatchObject({
      coins: first.coins,
      history: [],
      wagered: 0,
      spins: 0,
      total: 0,
      finished: false,
      version: 3,
    });
    client.send('slots_action', { ...spin, version: 3 });
    expect((await read()).waitMs).toBeGreaterThan(0);
    const rejected = await nextMessage<{ error: string }>(
      client,
      'action_rejected',
    );
    expect(rejected.error).toContain('Aguarde');
    expect(unparsedMessages([client], slots.serverMessageSchema)).toEqual([]);
  });
});

it('keeps the five latest bets and includes older stakes in the net result', async () => {
  const { SlotsSession } =
    await import('modules/activity/games/slots/slots-session');
  const user = 'history-player';
  let wallet = 500;
  const session = new SlotsSession(
    async () => wallet,
    async (_, stake, prize) => (wallet += prize - stake),
    () => undefined,
  );
  const start = Date.now();
  const clock = spyOn(Date, 'now');
  try {
    for (let version = 0; version < 6; version++) {
      clock.mockReturnValue(start + version * 750);
      await session.act(user, {
        kind: 'spin',
        version,
        bet: (version + 1) * 5,
      });
      if (!version)
        expect(
          await session.act(user, { kind: 'spin', version: 1, bet: 5 }),
        ).toContain('Aguarde');
    }
  } finally {
    clock.mockRestore();
  }
  wallet += 100;
  await session.refresh(user);
  const state = session.snapshot(user);
  expect(state.history.map((entry) => entry.bet)).toEqual([30, 25, 20, 15, 10]);
  expect(state.wagered).toBe(105);
  expect(state.total - state.wagered).toBe(wallet - 600);
});
