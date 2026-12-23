import { expect, test } from 'bun:test';
import { normalizeWord, reviewGame } from './review';

test('each guess narrows the previous set using the observed clues', () => {
  const { rows } = reviewGame(['carta', 'pinho', 'vinho'], 'vinho', [
    'carta',
    'vinho',
  ]);
  expect(rows.map(({ before, remaining }) => [before, remaining])).toEqual([
    [3, ['pinho', 'vinho']],
    [2, ['vinho']],
  ]);
});

test('counts only wasted turns after a unique clue', () => {
  const { rows, extra } = reviewGame(['pista', 'lista', 'vista'], 'lista', [
    'lugar',
    'canto',
    'lista',
  ]);
  expect(rows.map((r) => r.remaining.length)).toEqual([1, 1, 1]);
  expect(extra).toBe(1);
});

test('consumes duplicate letters and ignores accents on six-letter words', () => {
  const answers = ['banana', 'batata', 'bacana'];
  const { rows, extra } = reviewGame(answers, 'banana', [
    normalizeWord(' BANÂNA '),
  ]);
  expect(rows[0]?.remaining.length).toBe(1);
  expect(extra).toBe(0);
  expect(
    reviewGame(['carta', 'barra'], 'carta', ['arara']).rows[0]?.remaining
      .length,
  ).toBe(1);
});
