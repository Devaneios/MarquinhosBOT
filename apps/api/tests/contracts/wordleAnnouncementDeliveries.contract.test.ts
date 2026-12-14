import { callContract } from '@marquinhos/api-client/bot';
import * as contracts from '@marquinhos/contracts/http/routes/wordle/deliveries';
import {
  wordleCommunityDailyPresence,
  wordleGlobalDays,
  wordleGlobalSessions,
} from '@marquinhos/database/schema';
import { createTestDb, type TestDb } from '@marquinhos/database/testing';
import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { DB } from '../../src/database/database.tokens';
import { WordleModule } from '../../src/modules/wordle/wordle.module';
import {
  WORDLE_NOW,
  WORDLE_TODAY,
} from '../../src/modules/wordle/wordle.tokens';
import { startNestContractServer } from '../helpers/contractServer';

let testDb: TestDb;
let server: Awaited<ReturnType<typeof startNestContractServer>>;
const identity = {
  userId: 'contract-player',
  guildId: 'contract-guild',
  wordDate: '2026-12-06',
};
beforeAll(async () => {
  testDb = await createTestDb();
  await testDb.db.insert(wordleGlobalDays).values({
    word_date: identity.wordDate,
    word: 'termo',
    word_length: 5,
    created_at: 1,
  });
  await testDb.db.insert(wordleGlobalSessions).values({
    id: 'contract-session',
    user_id: identity.userId,
    word_date: identity.wordDate,
    guesses: JSON.stringify([
      {
        guess: 'termo',
        feedback: ['correct', 'correct', 'correct', 'correct', 'correct'],
      },
    ]),
    solved: true,
    solved_at: 2,
    attempts: 1,
    created_at: 1,
  });
  await testDb.db.insert(wordleCommunityDailyPresence).values({
    user_id: identity.userId,
    guild_id: identity.guildId,
    word_date: identity.wordDate,
    first_seen_at: 1,
  });
  server = await startNestContractServer(
    { imports: [WordleModule] },
    (builder) =>
      builder
        .overrideProvider(DB)
        .useValue(testDb.db)
        .overrideProvider(WORDLE_TODAY)
        .useValue(() => identity.wordDate)
        .overrideProvider(WORDLE_NOW)
        .useValue(() => Date.parse(`${identity.wordDate}T15:00:00Z`)),
  );
});
afterAll(async () => {
  await server?.close();
  await testDb?.drop();
});

describe('announcement delivery HTTP contracts', () => {
  it('requires bot authorization and rejects invalid dates at the HTTP boundary', async () => {
    const unauthorized = await fetch(
      `${server.origin}/api/wordle/announcement-deliveries/contract-guild`,
    );
    expect(unauthorized.status).toBe(401);
    const invalid = await fetch(
      `${server.origin}/api/wordle/announcement-deliveries/claim`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer contract-test-key',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...identity,
          wordDate: '2026-02-30',
          channelId: 'channel',
        }),
      },
    );
    expect(invalid.status).toBe(400);
  });
  it('validates the complete list, claim, release and acknowledgement roundtrip', async () => {
    expect(
      (
        await callContract(server.http, contracts.listAnnouncementDeliveries, {
          params: { guildId: identity.guildId },
        })
      ).data,
    ).toEqual([{ userId: identity.userId, wordDate: identity.wordDate }]);
    const first = (
      await callContract(server.http, contracts.claimAnnouncementDelivery, {
        body: { ...identity, channelId: 'channel' },
      })
    ).data.delivery!;
    expect(first.recoveryRequired).toBe(false);
    expect(
      (
        await callContract(server.http, contracts.releaseAnnouncementDelivery, {
          body: { ...identity, claimToken: first.claimToken, outcome: 'retry' },
        })
      ).data.released,
    ).toBe(true);
    const second = (
      await callContract(server.http, contracts.claimAnnouncementDelivery, {
        body: { ...identity, channelId: 'channel' },
      })
    ).data.delivery!;
    expect(
      (
        await callContract(
          server.http,
          contracts.completeAnnouncementDelivery,
          {
            body: {
              ...identity,
              claimToken: second.claimToken,
              messageId: 'message',
              revision: second.revision,
            },
          },
        )
      ).data.completed,
    ).toBe(true);
    expect(
      (
        await callContract(server.http, contracts.listAnnouncementDeliveries, {
          params: { guildId: identity.guildId },
        })
      ).data,
    ).toEqual([]);
  });
});
