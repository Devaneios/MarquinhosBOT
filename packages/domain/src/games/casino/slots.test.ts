import { describe, expect, it } from 'bun:test';
import { calculatePayout } from './slots';

describe('slots calculatePayout', () => {
  it('returns zero payout for empty, short, or literal ANY_TWO inputs', () => {
    expect(calculatePayout([])).toEqual({
      multiplier: 0,
      winType: 'Sem prêmio',
    });
    expect(calculatePayout(['🍒'])).toEqual({
      multiplier: 0,
      winType: 'Sem prêmio',
    });
    expect(calculatePayout(['🍒', '🍒'])).toEqual({
      multiplier: 0,
      winType: 'Sem prêmio',
    });
    expect(calculatePayout(['ANY_TWO'])).toEqual({
      multiplier: 0,
      winType: 'Sem prêmio',
    });
  });

  it('awards 3-of-a-kind and any-two payouts for valid 3-reel spins', () => {
    expect(calculatePayout(['🍒', '🍒', '🍒'])).toEqual({
      multiplier: 4,
      winType: '🍒🍒🍒',
    });
    expect(calculatePayout(['🍒', '🍋', '🍒'])).toEqual({
      multiplier: 2,
      winType: 'Dois iguais',
    });
  });
});
