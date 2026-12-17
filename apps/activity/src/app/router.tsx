import { HubScreen } from '@/features/hub/HubScreen';
import { RoomRoute } from '@/features/rooms/RoomRoute';
import { GAME_REGISTRY } from '@/games/registry';
import { GamePresence } from '@/games/shared/presence/GamePresence';
import { ConnectingScreen } from '@/games/shared/shell';
import type { DiscordIdentity } from '@/platform/discord/auth';
import { PresenceProvider } from '@/platform/discord/PresenceProvider';
import { Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

export function AppRoutes({
  identity,
  onAuthInvalid,
}: {
  identity: DiscordIdentity;
  onAuthInvalid: () => void;
}) {
  return (
    <PresenceProvider
      key={JSON.stringify([
        identity.userId,
        identity.guildId,
        identity.instanceId,
      ])}
      identity={identity}
    >
      <Routes>
        <Route index element={<HubScreen />} />
        <Route
          path="rooms"
          element={
            <RoomRoute identity={identity} onAuthInvalid={onAuthInvalid} />
          }
        />
        <Route path="games">
          {GAME_REGISTRY.map((game) => (
            <Route
              key={game.id}
              path={`${game.id}/*`}
              element={
                <GamePresence game={game.id}>
                  <Suspense
                    fallback={
                      <ConnectingScreen
                        subtitleKey="connectingSubtitle"
                        subtitleNs="common"
                      />
                    }
                  >
                    <game.Game
                      identity={identity}
                      onAuthInvalid={onAuthInvalid}
                    />
                  </Suspense>
                </GamePresence>
              }
            />
          ))}
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </PresenceProvider>
  );
}
