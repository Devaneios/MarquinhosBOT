import type { Status } from '@/games/shared/presence/useGameStatus';
import type { SnakeView } from './snakeMessages';

/** Describes public board progress without exposing private moves. */
export function boardStatus(view: SnakeView): Status {
  const { playerId, latest, config } = view;
  if (!latest || !playerId) return 'waiting';
  const { state } = latest;
  if (state.winner) return state.winner === playerId ? 'win' : 'loss';
  if (view.pausedOpponent) return 'opponent';
  if (state.snakes[playerId]?.alive === false) return 'eliminated';
  return ['snake', state.scores[playerId] ?? 0, config.winningScore];
}
