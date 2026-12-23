import { expect, test } from 'bun:test';
import { normalizeWord, reviewGame } from './review';

test('an exact hit can leave one answer even when the guess usually leaves several', () => {
  const { rows } = reviewGame(['carta', 'pinho', 'vinho'], 'carta', ['carta']);
  expect(rows[0]?.after).toBe(1);
  expect(rows[0]?.expectedReduction).toBeCloseTo(4 / 9);
});

test('counts only wasted turns after a unique clue and breaks ties by earliest guess', () => {
  const { rows, extra, best } = reviewGame(
    ['pista', 'lista', 'vista'],
    'lista',
    ['lugar', 'canto', 'lista'],
  );
  expect(rows.map((r) => r.after)).toEqual([1, 1, 1]);
  expect(extra).toBe(1);
  expect(best?.guess).toBe('lugar');
});

test('consumes duplicate letters and ignores accents on six-letter words', () => {
  const answers = ['banana', 'batata', 'bacana'];
  const { rows, extra } = reviewGame(answers, 'banana', [
    normalizeWord(' BANÂNA '),
  ]);
  expect(rows[0]?.after).toBe(1);
  expect(extra).toBe(0);
  expect(
    reviewGame(['carta', 'barra'], 'carta', ['arara']).rows[0]?.after,
  ).toBe(1);
});
