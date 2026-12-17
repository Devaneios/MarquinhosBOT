import { describe, expect, it } from 'bun:test';
import { BattleshipEngine } from './battleship/BattleshipEngine';
import { HangmanEngine } from './hangman/HangmanEngine';
import { generatePathGrid } from './maze/pathGrid';
import { generateWallGrid } from './maze/wallGrid';
import { MinesweeperEngine } from './minesweeper-versus/MinesweeperEngine';
import { RpsEngine } from './rock-paper-scissors/room/RpsEngine';
import { TowerEngine } from './tower-unstable/TowerEngine';
import { WordSearchRaceEngine } from './word-search-race/WordSearchRaceEngine';

describe('Standalone domain engine boundary guards', () => {
  it('enforces integer dimensions and bounds in MinesweeperEngine', () => {
    expect(() => new MinesweeperEngine({ width: 0 })).toThrow(RangeError);
    expect(
      () => new MinesweeperEngine({ width: 4, height: 4, mineCount: 16 }),
    ).toThrow(RangeError);
    const ms = new MinesweeperEngine({ width: 5, height: 5, mineCount: 1 });
    expect(ms.reveal('u1', 1.5, 2)).toEqual({ error: 'out_of_bounds' });
  });

  it('rejects non-integer coordinates in Tower, WordSearchRace, Battleship, and maze generators', () => {
    const tower = new TowerEngine(['u1', 'u2'], 1);
    expect(tower.pull('u1', 1.5, 0)).toEqual({
      success: false,
      error: 'Invalid level',
    });
    expect(tower.pull('u1', 0, 1.2)).toEqual({
      success: false,
      error: 'Invalid position',
    });

    const wsr = new WordSearchRaceEngine({ size: 8, words: ['ABC'] });
    expect(
      wsr.submitSelection('u1', { row: 1.5, col: 0 }, { row: 1, col: 2 }),
    ).toEqual({
      error: 'Selection out of bounds',
    });

    const bs = new BattleshipEngine();
    expect(
      bs.placeShips('p1', [
        { type: 'carrier', orientation: 'horizontal', x: 0.5, y: 0 },
        { type: 'battleship', orientation: 'horizontal', x: 0, y: 1 },
        { type: 'cruiser', orientation: 'horizontal', x: 0, y: 2 },
        { type: 'submarine', orientation: 'horizontal', x: 0, y: 3 },
        { type: 'destroyer', orientation: 'horizontal', x: 0, y: 4 },
      ]).ok,
    ).toBe(false);

    expect(() => generatePathGrid(4)).toThrow(RangeError);
    expect(() => generatePathGrid(1)).toThrow(RangeError);
    expect(() => generateWallGrid(2, 5)).toThrow(RangeError);
  });

  it('rejects multi-character guesses in Hangman and post-match picks in RpsEngine', () => {
    const hm = new HangmanEngine('apple');
    expect(hm.guessLetter('')).toBe(false);
    expect(hm.guessLetter('ab')).toBe(false);
    expect(hm.guessLetter('a')).toBe(true);

    const rps = new RpsEngine({ bestOf: 1 });
    expect(rps.submitPick('player1', 'rock')).toBe(true);
    expect(rps.submitPick('player2', 'scissors')).toBe(true);
    rps.resolveRound();
    expect(rps.getMatchWinner()).toBe('player1');
    expect(rps.submitPick('player1', 'paper')).toBe(false);
  });
});
