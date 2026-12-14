import type { Status } from '@/games/shared/presence/useGameStatus';
import type { ConnectFourView } from './connectFourMessages';

/** Describes public board progress without exposing private moves. */
export function boardStatus(view: ConnectFourView): Status {
  const { state, mySide } = view;
  if (!state) return 'waiting';
  if (view.restartStatus?.votes) return 'restart';
  if (state.isDraw) return 'draw';
  if (state.winner) return state.winner === mySide ? 'win' : 'loss';
  if (view.opponentDisconnected) return 'opponent';
  return state.currentTurn === mySide ? 'disc' : 'other';
}
