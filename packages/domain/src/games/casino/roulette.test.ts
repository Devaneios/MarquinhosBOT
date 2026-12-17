import { describe, expect, it } from 'bun:test';
import {
  applyRouletteAction,
  createRouletteChambers,
  getRouletteBulletCount,
  getRouletteRewardBonuses,
  getRouletteScores,
  type RouletteState,
} from './roulette';

const createState = (
  overrides: Partial<RouletteState> = {},
): RouletteState => ({
  chambers: [false, true, false, false, false, false],
  currentChamber: 0,
  totalChambers: 6,
  bullets: 1,
  survived: 0,
  gameOver: false,
  result: null,
  players: [
    { userId: 'one', username: 'One', alive: true, survived: 0 },
    { userId: 'two', username: 'Two', alive: true, survived: 0 },
  ],
  currentPlayerIndex: 0,
  mode: 'multiplayer',
  ...overrides,
});

describe('Russian roulette rules', () => {
  it('uses one or two bullets and places them in the selected chambers', () => {
    expect(getRouletteBulletCount(0)).toBe(1);
    expect(getRouletteBulletCount(0.99)).toBe(2);
    expect(createRouletteChambers(4, [1, 3])).toEqual([
      false,
      true,
      false,
      true,
    ]);
  });

  it('rejects actions from the wrong multiplayer player', () => {
    const result = applyRouletteAction(createState(), 'two', {
      type: 'pull_trigger',
    });

    expect(result.error).toBe('not-your-turn');
    expect(result.state.currentChamber).toBe(0);
  });

  it('advances after an empty chamber and awards survival points', () => {
    const result = applyRouletteAction(createState(), 'one', {
      type: 'pull_trigger',
    });

    expect(result.state.currentChamber).toBe(1);
    expect(result.state.players[0]?.survived).toBe(1);
    expect(result.state.currentPlayerIndex).toBe(1);
    expect(getRouletteScores(result.state)).toEqual({ one: 65, two: 50 });
  });

  it('ends on a bullet and calculates winner and loser reward bonuses', () => {
    const state = createState({ currentChamber: 1 });
    const result = applyRouletteAction(state, 'one', { type: 'pull_trigger' });

    expect(result.state.gameOver).toBe(true);
    expect(result.state.players[0]?.alive).toBe(false);
    expect(getRouletteRewardBonuses(result.state)).toEqual({
      one: { rank: 2, xpBonus: 0, won: false },
      two: { rank: 1, xpBonus: 40, won: true },
    });
  });

  it('charges a solo survival and resets the chamber when spinning', () => {
    const state = createState({
      mode: 'solo',
      players: [{ userId: 'one', username: 'One', alive: true, survived: 2 }],
      survived: 2,
      currentChamber: 3,
    });
    const result = applyRouletteAction(state, 'one', { type: 'spin_chamber' }, [
      true,
      false,
      false,
      false,
      false,
      false,
    ]);

    expect(result.state.survived).toBe(1);
    expect(result.state.currentChamber).toBe(0);
    expect(result.state.chambers[0]).toBe(true);
    expect(getRouletteScores(result.state)).toEqual({ one: 10 });
  });

  it('prevents infinite solo spin_chamber farming and wrong-user actions', () => {
    const solo = createState({
      mode: 'solo',
      players: [{ userId: 'one', username: 'One', alive: true, survived: 4 }],
      survived: 4,
      currentChamber: 4,
    });
    const wrongUser = applyRouletteAction(solo, 'intruder', {
      type: 'pull_trigger',
    });
    expect(wrongUser.error).toBe('not-your-turn');

    const safe = [false, false, false, false, false, true];
    const spin1 = applyRouletteAction(
      solo,
      'one',
      { type: 'spin_chamber' },
      safe,
    );
    expect(spin1.state.survived).toBe(3);
    expect(spin1.state.players[0]?.survived).toBe(3);

    const spin2 = applyRouletteAction(
      spin1.state,
      'one',
      { type: 'spin_chamber' },
      safe,
    );
    expect(spin2.state.survived).toBe(3);
    expect(spin2.state).toEqual(spin1.state);
  });

  it('continues multiplayer with 3+ players after a death until one survivor remains', () => {
    const state = createState({
      chambers: [true, false, false, false, true, false],
      currentChamber: 0,
      bullets: 2,
      players: [
        { userId: 'one', username: 'One', alive: true, survived: 0 },
        { userId: 'two', username: 'Two', alive: true, survived: 0 },
        { userId: 'three', username: 'Three', alive: true, survived: 0 },
      ],
    });

    // Player 1 hits bullet -> eliminated, match continues to player 2.
    const hit1 = applyRouletteAction(state, 'one', { type: 'pull_trigger' });
    expect(hit1.state.gameOver).toBe(false);
    expect(hit1.state.players[0]?.alive).toBe(false);
    expect(hit1.state.currentPlayerIndex).toBe(1);

    // Player 2 & 3 survive empty chambers and skip eliminated player 1.
    const s2 = applyRouletteAction(hit1.state, 'two', { type: 'pull_trigger' });
    expect(s2.state.currentPlayerIndex).toBe(2);
    const s3 = applyRouletteAction(s2.state, 'three', { type: 'pull_trigger' });
    expect(s3.state.currentPlayerIndex).toBe(1);

    // Advance to chamber 4 where player 2 hits bullet -> player 3 is last survivor -> gameOver!
    const s4 = applyRouletteAction(s3.state, 'two', { type: 'pull_trigger' });
    const hit2 = applyRouletteAction(s4.state, 'three', {
      type: 'pull_trigger',
    });
    expect(hit2.state.gameOver).toBe(true);
    const bonuses = getRouletteRewardBonuses(hit2.state);
    expect(bonuses['two']?.won).toBe(true);
    expect(bonuses['two']?.rank).toBe(1);
    expect(bonuses['three']?.rank).toBe(2);
    expect(bonuses['one']?.rank).toBe(3);
  });
});
