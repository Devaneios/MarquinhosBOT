import { useGameStatus } from '@/games/shared/presence/useGameStatus';
import {
  ConnectingScreen,
  ErrorScreen,
  GameHeader,
  GameMenu,
  menuButtonPrimary,
} from '@/games/shared/shell';
import { colyseusUrl } from '@/platform/api/apiBase';
import type { DiscordIdentity } from '@/platform/discord/auth';
import type { ActivityMessage } from '@/platform/realtime/colyseus/connection';
import { useColyseusRoom } from '@/platform/realtime/colyseus/useColyseusRoom';
import { useNavigateHome } from '@/shared/motion/transitions';
import { cn } from '@/shared/utils/cn';
import {
  serverMessageSchema,
  type WordChainClientMessage,
} from '@marquinhos/contracts/activity/games/wordChain';
import {
  ACTION_REJECTED,
  parseMessage,
} from '@marquinhos/contracts/activity/protocol';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { WordChainBoard } from './components/WordChainBoard';
import { boardStatus } from './session/presence';
import { useWordChainSession } from './session/useWordChainSession';
import {
  applyWordChainMessage,
  initialWordChainView,
  isServerReply,
} from './session/wordChainMessages';

export function WordChainGame({
  identity,
  onAuthInvalid,
}: {
  identity: DiscordIdentity;
  onAuthInvalid: () => void;
}) {
  const navigate = useNavigate();
  const navigateHome = useNavigateHome();
  const { t } = useTranslation(['word-chain', 'common']);
  const [mode, setMode] = useState<'single' | 'multi' | null>(null);
  const session = useWordChainSession(identity, mode, onAuthInvalid);
  const [inputValue, setInputValue] = useState('');
  const [view, setView] = useState(initialWordChainView);
  const { state: gameState, error, pausedOpponent } = view;
  const inputRef = useRef<HTMLInputElement>(null);
  const submitTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { send, connectionState } = useColyseusRoom(
    'word-chain',
    session.status === 'ready' ? session.session : null,
    colyseusUrl(),
    (raw: ActivityMessage) => {
      const message = parseMessage(serverMessageSchema, raw);
      if (!message) return;
      if (isServerReply(message) && submitTimeoutRef.current) {
        clearTimeout(submitTimeoutRef.current);
        submitTimeoutRef.current = null;
      }
      if (message.type === ACTION_REJECTED) setInputValue('');
      setView((current) => applyWordChainMessage(current, message));
    },
  );

  useEffect(() => {
    return () => {
      if (submitTimeoutRef.current) {
        clearTimeout(submitTimeoutRef.current);
      }
    };
  }, []);

  function submitWord() {
    const word = inputValue.trim();
    if (!word) return;

    setView((current) => ({ ...current, error: null }));
    send({ type: 'word', payload: { word } } satisfies WordChainClientMessage);
    setInputValue('');

    if (submitTimeoutRef.current) clearTimeout(submitTimeoutRef.current);
    submitTimeoutRef.current = setTimeout(() => {
      setView((current) => ({
        ...current,
        error: t('word-chain:noResponse'),
      }));
    }, 5000);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      submitWord();
    }
  }

  const isCurrentPlayer = gameState.currentTurn === identity.userId;
  const isGameOver = gameState.gameOver;

  useGameStatus(
    session.status === 'ready' ? boardStatus(view, identity.userId) : null,
    connectionState,
  );
  if (session.status === 'selecting-mode') {
    return (
      <GameMenu
        gameId="word-chain"
        onBack={() => navigateHome()}
        actions={[
          {
            key: 'single',
            labelKey: 'vsBot',
            labelNs: 'common',
            descriptionKey: 'vsBotDescription',
            onSelect: () => setMode('single'),
          },
          {
            key: 'multi',
            labelKey: 'vsPlayer',
            labelNs: 'common',
            descriptionKey: 'vsPlayerDescription',
            onSelect: () => navigate('/rooms?create=word-chain'),
          },
        ]}
      />
    );
  }

  if (session.status === 'connecting') {
    return (
      <ConnectingScreen
        subtitleKey="connectingSubtitle"
        subtitleNs="word-chain"
      />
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

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-[radial-gradient(circle_at_top,_rgba(255,176,0,0.12),_transparent_30%),linear-gradient(180deg,_rgba(255,255,255,0.02),_transparent_20%),var(--color-marquinhos-bg)]">
      <GameHeader
        titleKey="word-chain.name"
        titleNs="games"
        onBack={() => navigateHome()}
      />

      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden p-4 sm:p-6">
        <div className="notch-8 relative flex-1 overflow-hidden border border-marquinhos-border bg-black/20">
          <WordChainBoard
            currentTurn={gameState.currentTurn}
            players={gameState.players}
            gameOver={gameState.gameOver}
            winner={gameState.winner}
            usedWords={gameState.usedWords}
          />
          {pausedOpponent && !isGameOver && (
            <div className="notch-3 font-pixel animate-pong-blink absolute top-3 left-1/2 -translate-x-1/2 border border-marquinhos-accent bg-marquinhos-panel px-2.5 py-1 text-[11px] tracking-wide text-marquinhos-accent">
              {t('word-chain:opponentDisconnected')}
            </div>
          )}
        </div>

        {!isGameOver && (
          <div className="notch-8 flex flex-col gap-3 border border-marquinhos-border bg-marquinhos-panel px-4 py-4 shadow-[0_20px_40px_rgba(0,0,0,0.24)]">
            <div className="text-sm text-marquinhos-text-dim">
              {isCurrentPlayer
                ? t('word-chain:yourTurnPrompt')
                : t('word-chain:waitingForTurn', {
                    player: gameState.currentTurn,
                  })}
            </div>

            {gameState.currentWord && (
              <div className="font-pixel text-2xl text-marquinhos-accent">
                "
                {gameState.currentWord[
                  gameState.currentWord.length - 1
                ].toUpperCase()}
                "
              </div>
            )}

            <div className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  setView((current) => ({ ...current, error: null }));
                }}
                onKeyDown={handleKeyDown}
                disabled={!isCurrentPlayer || isGameOver}
                placeholder={t('word-chain:inputPlaceholder')}
                className={cn(
                  'flex-1 rounded-sm border border-marquinhos-border bg-marquinhos-bg px-3 py-2 text-sm text-marquinhos-text placeholder-marquinhos-text-dim focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marquinhos-accent disabled:cursor-not-allowed disabled:opacity-50',
                )}
              />
              <button
                type="button"
                onClick={submitWord}
                disabled={!isCurrentPlayer || isGameOver || !inputValue.trim()}
                className="notch-6 border border-marquinhos-accent bg-marquinhos-accent px-4 py-2 text-sm font-semibold text-black transition hover:bg-marquinhos-accent-hover disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {t('word-chain:submit')}
              </button>
            </div>

            {error && (
              <div className="text-sm text-marquinhos-danger">{error}</div>
            )}
          </div>
        )}

        {isGameOver && (
          <div className="notch-8 border border-marquinhos-border bg-marquinhos-panel px-4 py-6 text-center shadow-[0_20px_40px_rgba(0,0,0,0.24)]">
            <div className="font-pixel text-lg text-marquinhos-accent mb-2">
              {t('word-chain:gameOverTitle')}
            </div>
            <div className="text-sm text-marquinhos-text mb-4">
              {gameState.winner === identity.userId
                ? t('word-chain:youWon')
                : t('word-chain:playerWon', { player: gameState.winner })}
            </div>
            <button
              type="button"
              className={menuButtonPrimary}
              onClick={() => navigateHome()}
            >
              {t('common:backToHub')}
            </button>
          </div>
        )}

        {(connectionState === 'disconnected' ||
          connectionState === 'error') && (
          <div className="notch-6 border border-marquinhos-danger/40 bg-marquinhos-danger/10 p-3 text-center text-sm text-marquinhos-danger">
            {t('common:connectionLost')}
          </div>
        )}
      </main>
    </div>
  );
}
