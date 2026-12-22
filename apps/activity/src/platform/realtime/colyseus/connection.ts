import { devinfo, devwarn } from '@/shared/logging/devlog';
import { Client, type Room } from '@colyseus/sdk';
import {
  isPrivateCasino,
  type GameId,
} from '@marquinhos/contracts/activity/gameId';
import type { WsSession } from '@marquinhos/contracts/http/routes/activity';

export interface ActivityMessage {
  type: string;
  payload?: unknown;
}

// 'connecting'/'connected' track the join itself; 'disconnected' means the
// room connection dropped for good (consented leave, reconnection disabled,
// or the SDK's built-in reconnection exhausted its retries — see onLeave
// below); 'error' covers a rejected join. A transient network drop does NOT
// move us to 'disconnected': @colyseus/sdk retries the connection on its own
// (room.onDrop/room.onReconnect) and we stay 'connected' while that's in
// flight so the UI doesn't flash a "connection lost" banner for blips that
// self-heal. Callers decide what to render for each — this hook only tracks
// the state.
export type ColyseusConnectionState =
  'connecting' | 'connected' | 'disconnected' | 'error';

// Extracted from useColyseusRoom (mirrors useDiscordIdentity's runAuthFlow)
// so the connect/message-forwarding logic is testable without rendering a
// component, and shared between useColyseusRoom (single/local mode, owns its
// own connection) and RoomConnectionProvider (room-based multi mode, owns
// one shared connection for the whole room) without either importing from
// the other.
/**
 * Request an initial or resynchronized state snapshot from the room server after join
 * or reconnect for adapters that do not push full state on bare connection events.
 */
export function sendGameSync(room: Room, game: GameId): void {
  if (game === 'pong') room.send('sync');
  if (game === 'blackjack') room.send('blackjack_sync');
  if (game === 'slots') room.send('slots_sync');
  if (game === 'wordle') room.send('wordle_sync');
}

export function connectToRoom(
  game: GameId,
  session: WsSession,
  endpoint: string,
  onMessage: (message: ActivityMessage) => void,
): Promise<Room> {
  if (import.meta.env.MODE === 'pr-preview') {
    return import('./previewRoom').then(({ previewRoom }) =>
      previewRoom(game, onMessage),
    );
  }
  const client = new Client(endpoint);
  return client
    .joinOrCreate('match', {
      token: session.token,
      roomKey: session.roomKey,
      game,
    })
    .then((room) => {
      if (game === 'wordle' || isPrivateCasino(game))
        room.reconnection.minUptime = 0;
      room.onMessage('*', (type, payload) =>
        onMessage({ type: String(type), payload }),
      );
      sendGameSync(room, game);
      return room;
    });
}

// Extracted for the same reason as connectToRoom: testable without
// rendering. Wires up the SDK's post-join lifecycle signals on an already
// joined room — the caller decides what to do with each connectionState
// value (including guarding against a stale/cancelled effect).
export function wireRoomLifecycle(
  room: Room,
  game: GameId | (() => GameId),
  onConnectionStateChange: (state: ColyseusConnectionState) => void,
): void {
  const resolveGame = typeof game === 'function' ? game : () => game;
  devinfo('[colyseus] joined room', resolveGame(), room.roomId);

  // Transient drop: @colyseus/sdk is retrying the connection on its own
  // (exponential backoff, see Room.retryReconnection). We stay 'connected'
  // during this window instead of flashing an error — the state only moves
  // on genuine terminal outcomes below.
  room.onDrop((code, reason) => {
    devwarn('[colyseus] connection dropped, retrying...', code, reason);
  });
  room.onReconnect(() => {
    devinfo('[colyseus] reconnected');
    onConnectionStateChange('connected');
    sendGameSync(room, resolveGame());
  });
  // onLeave only fires for a genuinely terminal disconnect: consented
  // leave, reconnection disabled, room uptime too short to retry, or the
  // SDK exhausted its retries after a drop.
  room.onLeave((code, reason) => {
    devwarn('[colyseus] left room', code, reason);
    onConnectionStateChange('disconnected');
  });
  // Transport-level errors always precede a close event (handled by
  // onDrop/onLeave above), so we only log here for visibility instead of
  // transitioning state — acting on it would race the SDK's own
  // reconnection decision and show a false "connection lost" banner.
  room.onError((code, message) => {
    devwarn('[colyseus] room error', code, message);
  });
}
