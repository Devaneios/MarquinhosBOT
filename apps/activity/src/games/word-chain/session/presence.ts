import type { Status } from '@/games/shared/presence/useGameStatus';
import type { WordChainView } from './wordChainMessages';

/** Describes public board progress without exposing private moves. */
export function boardStatus(view: WordChainView, user: string): Status {
  const { state } = view;
  if (state.gameOver)
    return state.winner === user ? 'win' : state.winner ? 'loss' : 'over';
  if (view.pausedOpponent) return 'opponent';
  if (!state.currentTurn) return 'waiting';
  return [
    state.currentTurn === user ? 'chain' : 'chainWait',
    state.usedWords.length,
  ];
}
