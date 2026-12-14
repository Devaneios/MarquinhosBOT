import type { Status } from '@/games/shared/presence/useGameStatus';
import type { RpsView } from './rpsMessages';

/** Describes public board progress without exposing private moves. */
export function boardStatus(view: RpsView): Status {
  const { phase, roundState } = view;
  if (phase === 'match_end')
    return view.finalScore
      ? ['roundScore', view.finalScore.player1, view.finalScore.player2]
      : 'over';
  if (!roundState) return 'waiting';
  if (phase === 'round_result')
    return ['round', view.roundResult?.round ?? roundState.round];
  return [view.myPick ? 'picked' : 'pick', roundState.round];
}
