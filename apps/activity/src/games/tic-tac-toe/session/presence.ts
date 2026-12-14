import type { Status } from '@/games/shared/presence/useGameStatus';
import type { TicTacToeView } from './ticTacToeMessages';

/** Describes public board progress without exposing private moves. */
export function boardStatus(view: TicTacToeView): Status {
  const { state, player } = view;
  if (state.isDraw) return 'draw';
  if (state.winner) return state.winner === player ? 'win' : 'loss';
  return state.currentPlayer === player
    ? ['cross', state.moveCount + 1]
    : 'other';
}
