import type { Status } from '@/games/shared/presence/useGameStatus';
import type { BattleshipView } from './battleshipMessages';

/** Describes public board progress without exposing private moves. */
export function boardStatus(view: BattleshipView): Status {
  const { state, side } = view;
  if (!state || !side) return 'waiting';
  if (state.winner) return state.winner === side ? 'win' : 'loss';
  if (state.phase === 'placement')
    return state.placementReady[side] ? 'readyFleet' : 'placement';
  return state.turn === side ? 'aim' : 'defend';
}
