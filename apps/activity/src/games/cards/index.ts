import { lazyGame, lazyRoomBoard, type GameModule } from '@/games/GameModule';

export const cardsGame = {
  id: 'cards',
  status: 'PLAY',
  Game: lazyGame(() => import('./CardsGame'), 'CardsGame'),
  RoomBoard: lazyRoomBoard(
    () => import('./components/CardTableRoomBoard'),
    'CardTableRoomBoard',
  ),
} satisfies GameModule;
