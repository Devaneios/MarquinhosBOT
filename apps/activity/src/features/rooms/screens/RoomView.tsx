import { GAME_REGISTRY } from '@/games/registry';
import { GamePresence } from '@/games/shared/presence/GamePresence';
import { ConnectingScreen, ErrorScreen } from '@/games/shared/shell';
import type { DiscordIdentity } from '@/platform/discord/auth';
import { useRoomConnectionContext } from '@/platform/realtime/colyseus/RoomConnectionContext';
import type { GameId } from '@marquinhos/contracts/activity/gameId';
import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { RoomHeader } from '../components/RoomHeader';
import { RoomConnectionProvider } from '../connection/RoomConnectionProvider';

const RoomProgress = lazy(() => import('../connection/RoomProgress'));

function RoomPresence({ initial }: { initial: GameId }) {
  const ctx = useRoomConnectionContext();
  const game = ctx?.roomState?.game ?? initial;
  return (
    <GamePresence game={game} room>
      <RoomBoard />
    </GamePresence>
  );
}

function RoomBoard() {
  const ctx = useRoomConnectionContext();
  const { t } = useTranslation('rooms');

  // Connection-level states take priority over game-rendering — reuse the
  // existing ConnectingScreen/ErrorScreen pattern from App.tsx's own
  // identity-loading states, not a bespoke room-specific spinner/error UI.
  if (ctx?.connectionState === 'connecting' || !ctx) {
    return (
      <ConnectingScreen subtitleKey="connectingSubtitle" subtitleNs="common" />
    );
  }
  if (
    ctx.connectionState === 'error' ||
    ctx.connectionState === 'disconnected'
  ) {
    return <ErrorScreen message={t('roomConnectionLost')} />;
  }
  if (!ctx.roomState) return null; // connected, first state sync not yet received — one frame, no UI needed

  const game = GAME_REGISTRY.find((g) => g.id === ctx.roomState?.game);
  if (!game?.RoomBoard) {
    return (
      <div className="p-6 text-center text-sm text-marquinhos-text-dim">
        <Suspense fallback={null}>
          <RoomProgress />
        </Suspense>
        {t('spectatingNoLiveView')}
      </div>
    );
  }
  return (
    <Suspense
      fallback={
        <ConnectingScreen
          subtitleKey="connectingSubtitle"
          subtitleNs="common"
        />
      }
    >
      <game.RoomBoard />
    </Suspense>
  );
}

export function RoomView({
  identity,
  roomId,
  token,
  roomKey,
  game,
  queueEnabled,
  onLeave,
}: {
  identity: DiscordIdentity;
  roomId: string;
  token: string;
  roomKey: string;
  game: GameId;
  queueEnabled: boolean;
  onLeave: () => void;
}) {
  return (
    <RoomConnectionProvider
      roomId={roomId}
      session={{ token, roomKey }}
      game={game}
      queueEnabled={queueEnabled}
      identity={identity}
    >
      <div className="flex h-full flex-col">
        <RoomHeader onLeave={onLeave} />
        <div className="flex-1 overflow-auto">
          <RoomPresence initial={game} />
        </div>
      </div>
    </RoomConnectionProvider>
  );
}
