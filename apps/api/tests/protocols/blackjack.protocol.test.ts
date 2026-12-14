import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { createRealtimeTestDependencies } from '../helpers/realtimeTestDependencies';

const { createMatchRoom } = await import('../../src/realtime/MatchRoom');
const { bootColyseusTestServer, nextMessage, unparsedMessages } =
  await import('../helpers/colyseusTestServer');
const { mintWsSessionToken } = await import('../helpers/wsSessionTokens');
const { roomKey } = await import('modules/activity/room-key');
const blackjack =
  await import('@marquinhos/contracts/activity/games/blackjack');

type ColyseusTestServer = import('@colyseus/testing').ColyseusTestServer;
let colyseus: ColyseusTestServer;

const testRoomDependencies = createRealtimeTestDependencies();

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
    game: 'blackjack',
  } as const;
  return { token: mintWsSessionToken(identity), roomKey: roomKey(identity) };
}

describe('blackjack', () => {
  it('sends only the public hand, rejects invalid chips and syncs without replaying', async () => {
    const a = creds('blackjack-player');
    const room = await colyseus.createRoom('match', {
      ...a,
      game: 'blackjack',
    });
    const client = await colyseus.connectTo(room, a);
    await expect(
      colyseus.connectTo(room, creds('someone-else')),
    ).rejects.toThrow();
    const read = async () => {
      const raw = await nextMessage(client, 'blackjack_state');
      expect(raw).not.toHaveProperty('deck');
      return blackjack.stateSchema.parse(raw);
    };
    expect((await read()).coins).toBe(100);
    client.send('blackjack_action', { kind: 'deal', version: 0, bet: 1 });
    await nextMessage(client, 'action_rejected');
    const action = { kind: 'deal', version: 0, bet: 5 };
    client.send('blackjack_action', action);
    const first = await read();
    expect(first.version).toBe(1);
    expect(first.baseBet).toBe(5);
    if (first.active !== null) expect(first.dealer).toHaveLength(1);
    client.send('blackjack_action', action);
    expect(await read()).toEqual(first);
    await nextMessage(client, 'action_rejected');
    client.send('blackjack_sync');
    expect(await read()).toEqual(first);
    expect(unparsedMessages([client], blackjack.serverMessageSchema)).toEqual(
      [],
    );
  });
});
