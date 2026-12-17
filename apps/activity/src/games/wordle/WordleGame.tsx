import { ConnectingScreen, ErrorScreen } from '@/games/shared/shell';
import type { DiscordIdentity } from '@/platform/discord/auth';
import { useNavigateHome } from '@/shared/motion/transitions';
import {} from 'react-router-dom';
import { WordleBoard } from './components/WordleBoard';
import { WordleConnectingAnimation } from './components/WordleConnectingAnimation';
import { useWordleSession } from './session/useWordleSession';
import { useWordleGuildTheme } from './state/useWordleGuildTheme';
import { useWordleUserConfig } from './state/useWordleUserConfig';

export function WordleGame({
  identity,
  onAuthInvalid,
}: {
  identity: DiscordIdentity;
  onAuthInvalid: () => void;
}) {
  const navigateHome = useNavigateHome();
  const session = useWordleSession(identity, onAuthInvalid);
  const userConfig = useWordleUserConfig(identity.accessToken, onAuthInvalid);
  const guildTheme = useWordleGuildTheme(
    identity.accessToken,
    identity.guildId,
  );

  if (session.status === 'connecting' || userConfig.status === 'loading') {
    return (
      <ConnectingScreen subtitleKey="connectingSubtitle" subtitleNs="wordle">
        <WordleConnectingAnimation />
      </ConnectingScreen>
    );
  }

  if (session.status === 'error') {
    return (
      <ErrorScreen
        message={session.error}
        onRetryAuth={onAuthInvalid}
        onBack={() => navigateHome()}
      />
    );
  }

  if (userConfig.status === 'error') {
    return (
      <ErrorScreen
        message={userConfig.error}
        onRetryAuth={userConfig.retry}
        onBack={() => navigateHome()}
      />
    );
  }

  return (
    <WordleBoard
      session={session.session}
      appearance={guildTheme.theme}
      onSaveTheme={guildTheme.save}
      config={userConfig.config}
      onSaveConfig={userConfig.save}
      accessToken={identity.accessToken}
      guildId={identity.guildId}
      userId={identity.userId}
    />
  );
}
