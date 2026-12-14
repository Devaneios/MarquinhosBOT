import type { Status } from '@/games/shared/presence/useGameStatus';
import type { TowerView } from './towerMessages';

/** Describes public board progress without exposing private moves. */
export function boardStatus(view: TowerView, user: string): Status {
  const { state } = view;
  if (!state) return 'waiting';
  if (view.restartRequested) return 'restart';
  if (state.status === 'ended')
    return state.winner === user
      ? 'win'
      : state.lastPull?.toppled
        ? 'toppled'
        : 'over';
  if (state.eliminated.includes(user)) return 'eliminated';
  if (view.opponentDisconnected) return 'opponent';
  return [
    state.currentPlayer === user ? 'tower' : 'towerWait',
    state.totalRemoved,
  ];
}
