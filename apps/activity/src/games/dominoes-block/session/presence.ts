import type { Status } from '@/games/shared/presence/useGameStatus';
import type { DominoesView } from './dominoesMessages';

/** Describes public board progress without exposing private moves. */
export function boardStatus(view: DominoesView, user: string): Status {
  const { state } = view;
  if (!state) return 'waiting';
  if (view.restartRequested) return 'restart';
  if (state.winners?.includes(user) || state.winner === user) return 'win';
  if (state.blocked) return 'block';
  if (state.winner) return 'loss';
  if (view.disconnectedOpponent) return 'opponent';
  return state.currentPlayer === user ? 'tile' : 'other';
}
