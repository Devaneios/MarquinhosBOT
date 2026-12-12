import type { BlackjackState } from '@marquinhos/contracts/activity/games/blackjack';
import { expect, it } from 'bun:test';
import { roundFrames } from './roundTiming';

const before: BlackjackState = {
  version: 1,
  baseBet: 20,
  coins: 80,
  active: 0,
  allowed: ['hit', 'stand', 'double', 'split'],
  hands: [{ cards: [7, 20], bet: 20, result: null }],
  dealer: [9],
  history: [],
  stats: {
    rounds: 0,
    wins: 0,
    naturals: 0,
    splitWins: 0,
    best: 0,
    staked: 0,
    paid: 0,
  },
};

it('keeps awards and the paid balance hidden until the last dealer card settles', () => {
  const next: BlackjackState = {
    ...before,
    version: 2,
    active: null,
    allowed: [],
    coins: 120,
    hands: [{ ...before.hands[0]!, result: 'win' }],
    dealer: [9, 2, 1, 10],
    stats: {
      ...before.stats,
      rounds: 1,
      wins: 1,
      paid: 40,
      staked: 20,
      best: 20,
    },
    history: [{ stake: 20, paid: 40, results: ['win'] }],
  };
  const frames = roundFrames(before, next, { kind: 'stand', version: 1 });
  expect(frames.map((f) => f.table.dealer.length)).toEqual([1, 2, 3, 4, 4]);
  for (const { table } of frames.slice(0, -1)) {
    expect(table.coins).toBe(80);
    expect(table.hands[0]!.result).toBeNull();
    expect(table.history).toEqual([]);
    expect(table.stats.rounds).toBe(0);
  }
  expect(frames.at(-1)?.table).toEqual(next);
  expect(frames.at(-1)?.phase).toBe('reaction');
});

it('separates the pair before dealing one new card to each hand', () => {
  const next: BlackjackState = {
    ...before,
    coins: 60,
    version: 2,
    hands: [
      { bet: 20, cards: [7, 2], result: null },
      { bet: 20, cards: [20, 3], result: null },
    ],
  };
  const frames = roundFrames(before, next, { kind: 'split', version: 1 });
  expect(frames.map((f) => f.table.hands.map((h) => h.cards))).toEqual([
    [[7, 20]],
    [[7], [20]],
    [[7, 2], [20]],
    [
      [7, 2],
      [20, 3],
    ],
  ]);
  expect(frames.every((f) => f.hidden)).toBe(true);
});
