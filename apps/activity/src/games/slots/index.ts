import { lazyGame, type GameModule } from '@/games/GameModule';
export const slotsGame = {
  id: 'slots',
  status: 'PLAY',
  Game: lazyGame(() => import('./SlotsGame'), 'SlotsGame'),
} satisfies GameModule;
