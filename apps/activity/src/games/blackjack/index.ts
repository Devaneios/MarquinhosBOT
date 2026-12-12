import { lazyGame, type GameModule } from '@/games/GameModule';
export const blackjackGame = {
  id: 'blackjack',
  status: 'PLAY',
  Game: lazyGame(() => import('./BlackjackGame'), 'BlackjackGame'),
} satisfies GameModule;
