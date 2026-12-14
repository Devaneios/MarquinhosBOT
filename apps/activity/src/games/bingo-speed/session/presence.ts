import type { Status } from '@/games/shared/presence/useGameStatus';
import type { BingoSpeedView } from './bingoSpeedMessages';

/** Describes public board progress without exposing private moves. */
export function boardStatus(view: BingoSpeedView, user: string): Status {
  if (view.winner) return view.winner === user ? 'bingo' : 'over';
  return view.cardLoaded ? ['drawn', view.drawnNumbers.size] : 'waiting';
}
