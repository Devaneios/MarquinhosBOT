import { db } from '@marquinhos/database/client';
import { blackjackTables } from '@marquinhos/database/schema';
import { handValue } from '@marquinhos/domain/games/casino/blackjack';
import { expect, it } from 'bun:test';
import { BlackjackService } from 'modules/activity/games/blackjack/blackjack.service';
import {
  advance,
  emptyTable,
  view,
} from 'modules/activity/games/blackjack/table';
import { randomUUID } from 'node:crypto';
import { createRealtimeTestDependencies } from './helpers/realtimeTestDependencies';

function deal(...cards: number[]) {
  const table = emptyTable();
  const coins = advance(table, 100, { kind: 'deal', bet: 20, version: 0 }, () =>
    cards.reverse(),
  );
  return { table, coins };
}
it('settles naturals, including a simultaneous natural and a dealer-only natural', () => {
  expect(deal(0, 2, 9, 3).coins).toBe(130);
  expect(deal(0, 13, 9, 22).coins).toBe(100);
  expect(deal(2, 13, 9, 22).coins).toBe(80);
  expect(handValue([0, 13, 8])).toEqual({ total: 21, soft: true });
  expect(handValue([0, 13, 8, 1])).toEqual({ total: 13, soft: false });
});
it('keeps the hole card private, stands on soft 17 and rejects a replay', () => {
  const { table } = deal(9, 0, 7, 5, 6);
  const state = view(table, 80);
  expect(state.dealer).toEqual([0]);
  expect(state).not.toHaveProperty('deck');
  expect(advance(table, 80, { kind: 'stand', version: 1 })).toBe(120);
  expect(table.dealer).toEqual([0, 5]);
  expect(advance(table, 120, { kind: 'stand', version: 1 })).toBeNull();
  expect(table.stats.rounds).toBe(1);
});
it('doubles only with coverage, takes one card and settles a bust once', () => {
  const { table } = deal(9, 8, 7, 4, 21);
  expect(advance(table, 10, { kind: 'double', version: 1 })).toBeNull();
  expect(advance(table, 80, { kind: 'double', version: 1 })).toBe(60);
  expect(table.history[0]).toEqual({ stake: 40, paid: 0, results: ['loss'] });
});
it('splits equal ranks once, tracks each stake and skips completed hands', () => {
  const { table } = deal(7, 9, 20, 6, 2, 3, 22, 5);
  expect(advance(table, 80, { kind: 'split', version: 1 })).toBe(60);
  expect(advance(table, 60, { kind: 'split', version: 2 })).toBeNull();
  expect(advance(table, 60, { kind: 'double', version: 2 })).toBe(40);
  expect(table.active).toBe(1);
  expect(advance(table, 40, { kind: 'hit', version: 3 })).toBe(40);
  expect(advance(table, 40, { kind: 'stand', version: 4 })).toBe(160);
  expect(table.stats).toMatchObject({
    staked: 60,
    paid: 120,
    splitWins: 1,
    naturals: 0,
  });
});
it('deals one card to split aces and pays 21 as an ordinary win', () => {
  const { table } = deal(0, 9, 13, 6, 22, 35);
  expect(advance(table, 80, { kind: 'split', version: 1 })).toBe(140);
  expect(table.active).toBeNull();
  expect(table.history[0]?.results).toEqual(['win', 'win']);
});
it('serializes across instances, resumes a hand and shares the Slots wallet', async () => {
  const user = randomUUID(),
    guild = randomUUID();
  const service = new BlackjackService(db);
  const { table } = deal(9, 8, 7, 6, 10);
  await db
    .insert(blackjackTables)
    .values({ user_id: user, guild_id: guild, snapshot: table });
  const wallet = createRealtimeTestDependencies().gamification;
  await wallet.getUserLevel(user, guild);
  await wallet.settleWager(user, guild, 20, 0);
  const stand = () =>
    new BlackjackService(db).play(user, guild, { kind: 'stand', version: 1 });
  const replies = await Promise.all([stand(), stand()]);
  expect(replies.filter((r) => r.rejected)).toHaveLength(1);
  expect((await service.play(user, guild)).state.coins).toBe(120);
  expect(await wallet.settleSlots(user, guild, 100, 0)).toBe(20);
  expect((await service.play(user, guild)).state.coins).toBe(20);
  expect((await service.play(user, 'other')).state.version).toBe(0);
});
it('validates chip increments and settles half coins in the player’s favor', () => {
  const table = emptyTable();
  for (const bet of [0, 1, 6, 105])
    expect(advance(table, 100, { kind: 'deal', version: 0, bet })).toBeNull();
  expect(
    advance(table, 100, { kind: 'deal', version: 0, bet: 5 }, () => [
      3, 9, 2, 0,
    ]),
  ).toBe(108);
  expect(table.history[0]?.paid).toBe(13);
  expect(
    advance(table, 1000, { kind: 'deal', version: 1, bet: 1000 }, () => [
      3, 9, 2, 0,
    ]),
  ).toBe(2500);
});
