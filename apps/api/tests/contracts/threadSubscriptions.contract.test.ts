import { callContract } from '@marquinhos/api-client/bot';
import * as routes from '@marquinhos/contracts/http/routes/threadSubscriptions';
import { createTestDb, type TestDb } from '@marquinhos/database/testing';
import { afterAll, beforeAll, expect, it } from 'bun:test';
import { DB } from '../../src/database/database.tokens';
import { ThreadSubscriptionsModule } from '../../src/modules/thread-subscriptions/thread-subscriptions.module';
import { startNestContractServer } from '../helpers/contractServer';

let testDb: TestDb;
let server: Awaited<ReturnType<typeof startNestContractServer>>;
beforeAll(async () => {
  testDb = await createTestDb();
  server = await startNestContractServer(
    { imports: [ThreadSubscriptionsModule] },
    (b) => b.overrideProvider(DB).useValue(testDb.db),
  );
}, 30000);
afterAll(async () => {
  await server?.close();
  await testDb?.drop();
});

it('isolates preferences by guild, channel and member and replaces only selected modes', async () => {
  const guildId = '100000000000000001',
    userId = '200000000000000001',
    a = '300000000000000001',
    b = '300000000000000002';
  const member = { guildId, userId };
  const lookup = async (channelId: string) =>
    (
      await callContract(server.http, routes.subscribers, {
        params: { guildId, channelId },
      })
    ).data;
  expect(
    (
      await fetch(
        server.origin + '/api/thread-subscriptions/' + guildId + '/' + a,
      )
    ).status,
  ).toBe(401);
  await callContract(server.http, routes.subscriptions, {
    body: { ...member, change: { channelIds: [a, b, a], mode: 'fallback' } },
  });
  await callContract(server.http, routes.subscriptions, {
    body: { ...member, change: { channelIds: [a], mode: 'mention' } },
  });
  expect(await lookup(a)).toEqual([{ userId, mode: 'mention' }]);
  expect(await lookup(b)).toEqual([{ userId, mode: 'fallback' }]);
  for (const other of [
    { guildId: a, userId },
    { guildId, userId: b },
  ]) {
    expect(
      (await callContract(server.http, routes.subscriptions, { body: other }))
        .data,
    ).toEqual([]);
  }
  expect(
    (
      await callContract(server.http, routes.subscriptions, {
        body: { ...member, change: { channelIds: [a], mode: null } },
      })
    ).data,
  ).toEqual([{ channelId: b, mode: 'fallback' }]);
  expect(await lookup(a)).toEqual([]);
});
