import { ConnectingScreen, ErrorScreen } from '@/games/shared/shell';
import type { DiscordIdentity } from '@/platform/discord/auth';
import { useNavigateHome } from '@/shared/motion/transitions';
import type {
  BestOf,
  BotDifficulty,
  GameMode,
  PongRulesetId,
  WinScore,
} from '@marquinhos/contracts/activity/pong/types';
import { useNavigate } from 'react-router-dom';
import { PongBoard } from './components/PongBoard';
import { PongMenus } from './components/PongMenus';
import { usePongSession } from './session/usePongSession';

export function PongGame({
  identity,
  onAuthInvalid,
}: {
  identity: DiscordIdentity;
  onAuthInvalid: () => void;
}) {
  const navigate = useNavigate();
  const navigateHome = useNavigateHome();
  const { session, selectMode, backToMenu } = usePongSession(
    identity,
    onAuthInvalid,
  );

  function toMainMenu() {
    backToMenu();
    navigate('/games/pong', { replace: true });
  }

  function handleSelectMode(
    mode: GameMode,
    difficulty: BotDifficulty,
    winScore: WinScore,
    sound: boolean,
    ruleset: PongRulesetId,
    bestOf: BestOf,
    ranked: boolean,
  ) {
    if (mode === 'multi') {
      navigate(`/rooms?create=pong&ruleset=${encodeURIComponent(ruleset)}`);
      return;
    }
    selectMode(mode, difficulty, winScore, sound, ruleset, bestOf, ranked);
  }

  if (session.status === 'selecting-mode') {
    return (
      <PongMenus
        identity={identity}
        onSelectMode={handleSelectMode}
        onExitToHub={() => navigateHome()}
      />
    );
  }

  if (session.status === 'connecting') {
    return (
      <ConnectingScreen subtitleKey="connectingSubtitle" subtitleNs="pong" />
    );
  }

  if (session.status === 'error') {
    return (
      <ErrorScreen
        message={session.error}
        onRetryAuth={onAuthInvalid}
        onBack={toMainMenu}
      />
    );
  }

  return (
    <PongBoard
      session={session.session}
      mode={session.mode}
      sound={session.sound}
      onMainMenu={toMainMenu}
    />
  );
}
