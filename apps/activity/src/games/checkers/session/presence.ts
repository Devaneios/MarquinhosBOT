import type { Status } from '@/games/shared/presence/useGameStatus';
import type { CheckersView } from './checkersMessages';

/** Describes public board progress without exposing private moves. */
export function boardStatus(view: CheckersView): Status {
  const { state, myColor } = view;
  if (!state) return 'waiting';
  if (state.winner) return state.winner === myColor ? 'win' : 'loss';
  if (view.notice === 'opponentDisconnected') return 'opponent';
  if (state.turn !== myColor) return 'other';
  return state.mustContinueFrom ? 'capture' : 'turn';
}
