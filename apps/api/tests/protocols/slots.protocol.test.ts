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
    expect(first.total).toBe(10 * first.last!.multiplier);
    client.send('slots_action', spin);
    expect(await read()).toEqual(first);
    client.reconnection.minUptime = 0;
    client.connection.close(4010);
    expect(await read()).toEqual(first);
    client.send('slots_sync');
    expect(await read()).toEqual(first);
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
      spins: 0,
      total: 0,
      finished: false,
      version: 3,
    });
    client.send('slots_action', { ...spin, version: 3 });
    const rejected = await nextMessage<{ error: string }>(
      client,
      'action_rejected',
    );
    expect(rejected.error).toContain('Aguarde');
    expect(unparsedMessages([client], slots.serverMessageSchema)).toEqual([]);
  });
});
