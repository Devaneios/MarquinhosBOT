import type { DiscordIdentity } from '@/platform/discord/auth';
import { useNavigateHome } from '@/shared/motion/transitions';
import {
  isGameId,
  isPrivateCasino,
} from '@marquinhos/contracts/activity/gameId';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RoomLobbyScreen, type RoomReadyInfo } from './screens/RoomLobbyScreen';
import { RoomView } from './screens/RoomView';

export function RoomRoute({
  identity,
  onAuthInvalid,
}: {
  identity: DiscordIdentity;
  onAuthInvalid?: () => void;
}) {
  const navigateHome = useNavigateHome();
  const [searchParams] = useSearchParams();
  const [joined, setJoined] = useState<RoomReadyInfo | null>(null);

  if (!joined) {
    const createGame = searchParams.get('create');
    const createRuleset = searchParams.get('ruleset') ?? undefined;
    return (
      <RoomLobbyScreen
        identity={identity}
        preselectedGame={
          isGameId(createGame) && !isPrivateCasino(createGame)
            ? createGame
            : undefined
        }
        preselectedRuleset={createRuleset}
        onRoomReady={setJoined}
        onAuthInvalid={onAuthInvalid}
        onBack={() => navigateHome()}
      />
    );
  }

  return (
    <RoomView identity={identity} {...joined} onLeave={() => navigateHome()} />
  );
}
