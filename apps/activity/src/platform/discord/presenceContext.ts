import type { GameId } from '@marquinhos/contracts/activity/gameId';
import { createContext } from 'react';

export const PresenceGame = createContext<{
  game: GameId;
  occupied?: number;
  capacity?: number;
} | null>(null);
