import type { GameId } from '@marquinhos/contracts/activity/gameId';
import type {
  PlayingMember,
  SharedGame,
} from '@marquinhos/contracts/http/routes/activity';
import { createContext } from 'react';

export const PresenceGame = createContext<{
  game: GameId;
  occupied?: number;
  capacity?: number;
} | null>(null);
export const PublishGame = createContext<
  ((value: SharedGame | null) => void) | null
>(null);
export const PlayingNowContext = createContext<{
  sharing: boolean;
  setSharing: (enabled: boolean) => void;
  members: PlayingMember[];
  names: Record<string, string>;
  status: 'loading' | 'ready' | 'unavailable';
} | null>(null);
