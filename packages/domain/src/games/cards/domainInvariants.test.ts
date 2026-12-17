import { describe, expect, it } from 'bun:test';
import { CheckersEngine } from '../checkers/CheckersEngine';
import { Deck } from './core/deck';
import { truco1v1Definition } from './rulesets/truco/TrucoDefinition';

describe('Cards & Checkers domain invariants', () => {
  it('Deck.remove does not duplicate cards when given duplicate ids', () => {
    const deck = new Deck([{ id: 'a' }, { id: 'b' }]);
    const removed = deck.remove(['a', 'a']);
    expect(removed).toEqual([{ id: 'a' }]);
    expect(deck.toArray()).toEqual([{ id: 'b' }]);
  });

  it('TrucoDefinition rejects play_card and call_truco once the match/hand is over', () => {
    const initial = truco1v1Definition.setup({
      players: [
        { userId: 'u1', seatIndex: 0 },
        { userId: 'u2', seatIndex: 1 },
      ],
      options: undefined,
      seed: 1,
    });
    const ended = { ...initial, handOver: true };
    const u1Card = truco1v1Definition
      .legalMoves(initial, 'u1')
      .find((m) => m.move === 'play_card')!.args as { cardId: string };

    expect(
      truco1v1Definition.moves.play_card!.validate(ended, 'u1', u1Card).ok,
    ).toBe(false);
    expect(
      truco1v1Definition.moves.call_truco!.validate(ended, 'u1', undefined).ok,
    ).toBe(false);
  });

  it('CheckersEngine.getLegalMoves keeps opponent moves available during active player multi-jump', () => {
    const engine = new CheckersEngine();
    const internal = engine as unknown as {
      mustContinueFrom: { row: number; col: number } | null;
      turn: 'black' | 'red';
    };
    internal.turn = 'black';
    internal.mustContinueFrom = { row: 5, col: 0 };

    expect(engine.getLegalMoves('red').length).toBeGreaterThan(0);
  });
});
