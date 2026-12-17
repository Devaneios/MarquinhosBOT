import { lazyGame, lazyRoomBoard, type GameModule } from '@/games/GameModule';

export const pongGame = {
  id: 'pong',
  status: 'PLAY',
  Game: lazyGame(() => import('./PongGame'), 'PongGame'),
  RoomBoard: lazyRoomBoard(
    () => import('./components/PongRoomBoard'),
    'PongRoomBoard',
  ),
} satisfies GameModule;
