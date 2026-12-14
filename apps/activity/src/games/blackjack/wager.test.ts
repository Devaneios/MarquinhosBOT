import { expect, it } from 'bun:test';
import { nextBet, stack } from './wager';

it('conserves the wallet, including unplayable change, throughout a hold', () => {
  for (const coins of [5, 17, 100, 103, 1000, 2043, 100000]) {
    let bet = 0;
    for (;;) {
      const rest = stack(coins - bet, true);
      const total = [...rest, ...stack(bet)].reduce(
        (sum, l) => sum + l.value * l.count,
        0,
      );
      expect(total).toBe(coins);
      if (coins - bet < 5) break;
      expect(rest.at(-1)?.value).toBe(5);
      const next = nextBet(bet, coins);
      expect(next).toBeGreaterThan(bet);
      bet = next;
    }
    expect(nextBet(bet, coins)).toBe(bet);
  }
});
it('exchanges smaller chips at denomination boundaries', () => {
  for (const value of [5, 10, 20, 50, 100, 500, 1000])
    expect(stack(value)).toEqual([{ value, count: 1 }]);
  expect(nextBet(95, 1000)).toBe(100);
  expect(nextBet(950, 1000)).toBe(1000);
});
