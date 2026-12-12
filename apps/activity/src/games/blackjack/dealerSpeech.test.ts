import games from '@/i18n/locales/pt-BR/games.json';
import { expect, it } from 'bun:test';
import { createPicker, expressions, outcome, type Cue } from './dealerSpeech';

const speech = games.blackjack.speech;
it('cycles through every variation per event without repeating at the boundary', () => {
  const pick = createPicker();
  for (const cue of Object.keys(speech) as Cue[]) {
    const lines = speech[cue];
    expect(lines.length).toBeGreaterThanOrEqual(4);
    const cycle = lines.map(() => pick(cue, lines));
    expect(new Set(cycle).size).toBe(lines.length);
    expect(pick(cue, lines)).not.toBe(cycle.at(-1)!);
  }
});
it('distinguishes naturals, ordinary 21, busts and split results', () => {
  const win = { cards: [9, 4, 5], bet: 20, result: 'win' as const };
  const loss = { cards: [9, 4, 6], bet: 20, result: 'loss' as const };
  const dealer = [9, 7];
  expect(outcome({ hands: [win], dealer })).toBe('twentyOne');
  expect(outcome({ hands: [loss], dealer })).toBe('bust');
  expect(outcome({ hands: [win], dealer: [9, 5, 6] })).toBe('dealerBust');
  expect(outcome({ hands: [win, loss], dealer })).toBe('splitMixed');
  expect(outcome({ hands: [win, win], dealer })).toBe('splitWin');
  expect(
    outcome({
      hands: [{ ...win, cards: [0, 9], result: 'push' }],
      dealer: [13, 22],
    }),
  ).toBe('bothNatural');
});

it('assigns a face to every line and keeps the specific idle jokes in sync', () => {
  for (const cue of Object.keys(speech) as Cue[]) {
    expect(expressions[cue]).toHaveLength(speech[cue].length);
  }
  for (const [text, face] of [
    ['Pisca', 'wink'],
    ['protetor de tela', 'sleepy'],
    ['pôquer', 'poker'],
  ] as const) {
    const index = speech.idle.findIndex((line) => line.includes(text));
    expect(expressions.idle[index]).toBe(face);
  }
});
