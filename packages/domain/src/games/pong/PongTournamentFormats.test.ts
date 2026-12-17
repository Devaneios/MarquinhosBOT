import { describe, expect, it } from 'bun:test';
import {
  doubleElimination,
  type PongTournamentPlayer,
} from './PongTournamentFormats';

function makePlayers(count: number): PongTournamentPlayer[] {
  return Array.from({ length: count }, (_, i) => ({
    userId: `p${i + 1}`,
    rating: 2000 - i * 100,
  }));
}

describe('PongTournamentFormats doubleElimination', () => {
  it('omits lower bracket and grand final for 2 players so no dangling sources exist', () => {
    const pairings = doubleElimination(makePlayers(2));
    expect(pairings).toHaveLength(1);
    expect(pairings[0]).toMatchObject({
      bracket: 'upper',
      round: 1,
      playerA: 'p1',
      playerB: 'p2',
    });
  });

  it('separates seeds 1 and 2 into opposite bracket halves for 8 players', () => {
    const pairings = doubleElimination(makePlayers(8));
    const upperR1 = pairings.filter(
      (p) => p.bracket === 'upper' && p.round === 1,
    );
    expect(upperR1.map((m) => [m.playerA, m.playerB])).toEqual([
      ['p1', 'p8'],
      ['p4', 'p5'],
      ['p2', 'p7'],
      ['p3', 'p6'],
    ]);
  });
});
