import { describe, expect, it } from 'bun:test';
import { BingoSpeedEngine } from './BingoSpeedEngine';

describe('BingoSpeedEngine verifyBingoClaim', () => {
  it('accepts a valid column bingo even when an earlier row has an undrawn marked number', () => {
    const engine = new BingoSpeedEngine();
    const board = [
      [1, 2, 3, 4, 5],
      [16, 17, 18, 19, 20],
      [31, 32, 0, 34, 35],
      [46, 47, 48, 49, 50],
      [61, 62, 63, 64, 65],
    ];
    const card = engine.createTestCard(board);

    // Draw only column 0 numbers (plus row 0 numbers except 5).
    const internals = engine as unknown as { drawnNumbers: Set<number> };
    for (const num of [1, 2, 3, 4, 16, 31, 46, 61]) {
      internals.drawnNumbers.add(num);
    }

    // Mark all of Row 0 (includes undrawn 5!) AND all of Column 0 (all drawn).
    for (let c = 0; c < 5; c++) card.marked[0]![c] = true;
    for (let r = 0; r < 5; r++) card.marked[r]![0] = true;

    expect(engine.verifyBingoClaim(card, 0)).toBe(true);
  });
});
