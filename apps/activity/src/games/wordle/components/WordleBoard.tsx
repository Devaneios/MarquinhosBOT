import { Keyboard } from '@/games/shared/keyboard';
import { FEEDBACK_COLORS } from '@/games/shared/letterFeedback';
import type { WsSession } from '@/games/shared/session/gameSession';
import {
  backChipClass,
  ConnectingScreen,
  ErrorScreen,
  GameHeader,
} from '@/games/shared/shell';
import { useAchievementBanners } from '@/shared/achievements/hooks/useAchievementBanners';
import { useAchievementBannersPaused } from '@/shared/achievements/hooks/useAchievementBannersPaused';
import { transitionTo, useNavigateHome } from '@/shared/motion/transitions';
import type {
  WordleTheme,
  WordleUserConfig,
} from '@marquinhos/contracts/wordle';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  ViewTransition,
} from 'react';
import { useTranslation } from 'react-i18next';
import { getWordleAlbum } from '../api/wordleAlbumApi';
import { listWordleBingo } from '../api/wordleBingoApi';
import {
  createWordleChallenge,
  joinWordleChallenge,
  listWordleChallenges,
} from '../api/wordleChallengesApi';
import { getWordleGallery } from '../api/wordleGalleryApi';
import { getWordleGoals } from '../api/wordleGoalsApi';
import { equipWordleReward, getWordleRewards } from '../api/wordleRewardsApi';
import {
  getWordleShowcase,
  updateWordleShowcase,
} from '../api/wordleShowcaseApi';
import { playAchievementChime } from '../audio/achievementChime';
import {
  buildKeyboardRows,
  ENTRANCE_MS,
  WORDLE_FOCUS_KEYS,
} from '../constants';
import { useWordleBoard } from '../state/useWordleBoard';
import { useWordlePresence } from '../state/useWordlePresence';
import { AchievementIcon } from './AchievementIcon';
import { CurrentRow } from './CurrentRow';
import { GuessRow } from './GuessRow';
import { WordleAchievementDetail } from './WordleAchievementDetail';
import { WordleAchievementsScreen } from './WordleAchievementsScreen';
import { WordleAlbumScreen } from './WordleAlbumScreen';
import {
  WordleChristmasDecor,
  WordleChristmasPocket,
  WordleChristmasTrim,
} from './WordleChristmasDecor';
import { WordleConnectingAnimation } from './WordleConnectingAnimation';
import { WordleReview } from './WordleReview';
import { WordleSettingsScreen } from './WordleSettingsScreen';
import { WordleStatsPanel } from './WordleStatsPanel';
import { WordleStatsScreen } from './WordleStatsScreen';

const ENABLE_SHOWCASE_REWARDS_AND_ALBUM = false;
const ACHIEVEMENT_BANNER_TEST_CASES = [
  { rarity: 'common', icon: '/achievements/wins_1.png' },
  { rarity: 'rare', icon: '/achievements/wins_50.png' },
  { rarity: 'epic', icon: '/achievements/wins_100.png' },
  { rarity: 'legendary', icon: '/achievements/wins_365.png' },
] as const;

export function WordleBoard({
  session,
  config,
  onSaveConfig,
  appearance = 'default',
  onSaveTheme,
  accessToken,
  guildId,
  userId,
}: {
  session: WsSession;
  config: WordleUserConfig;
  onSaveConfig: (config: WordleUserConfig) => Promise<void>;
  appearance?: WordleTheme;
  onSaveTheme?: (theme: WordleTheme) => Promise<void>;
  accessToken?: string;
  guildId?: string;
  userId?: string;
}) {
  const navigateHome = useNavigateHome();
  const { t } = useTranslation(['wordle', 'common']);
  const canEditProfile = ENABLE_SHOWCASE_REWARDS_AND_ALBUM && !!accessToken;
  const canOpenAlbum = canEditProfile && !!guildId;
  const loadShowcase = useCallback(
    () => getWordleShowcase(accessToken!),
    [accessToken],
  );
  const saveShowcase = useCallback(
    (ids: string[]) => updateWordleShowcase(accessToken!, ids),
    [accessToken],
  );
  const loadAlbum = useCallback(
    () => getWordleAlbum(accessToken!, guildId!),
    [accessToken, guildId],
  );
  const loadGoals = useCallback(
    () => getWordleGoals(accessToken!, guildId!),
    [accessToken, guildId],
  );
  const loadBingo = useCallback(
    () => listWordleBingo(accessToken!, guildId!),
    [accessToken, guildId],
  );
  const loadGallery = useCallback(
    () => getWordleGallery(accessToken!, guildId!),
    [accessToken, guildId],
  );
  const loadChallenges = useCallback(
    () => listWordleChallenges(accessToken!, guildId!),
    [accessToken, guildId],
  );
  const createChallenge = useCallback(
    (pattern: string, closesAt: number) =>
      createWordleChallenge(accessToken!, guildId!, pattern, closesAt),
    [accessToken, guildId],
  );
  const joinChallenge = useCallback(
    (id: string) => joinWordleChallenge(accessToken!, guildId!, id),
    [accessToken, guildId],
  );
  const loadRewards = useCallback(
    () => getWordleRewards(accessToken!),
    [accessToken],
  );
  const equipReward = useCallback(
    (kind: 'title' | 'frame', id: string | null) =>
      equipWordleReward(accessToken!, kind, id),
    [accessToken],
  );
  const [subScreen, setSubScreen] = useState<
    'playing' | 'settings' | 'achievements' | 'album' | 'stats'
  >('playing');
  const [pendingDetailId, setPendingDetailId] = useState<string | null>(null);
  const [collectionDetailOpen, setCollectionDetailOpen] = useState(false);
  const achievementButton = useRef<HTMLButtonElement>(null);
  const restoreBoardFocus = useRef(false);
  const suspendInputRef = useRef<() => void>(() => {});
  const requestDetail = useCallback((id: string) => {
    suspendInputRef.current();
    setPendingDetailId(id);
    setSubScreen('playing');
  }, []);
  const {
    achievementsEnabled,
    achievements,
    activeIndex,
    backspace,
    connectionState,
    currentLetters,
    error,
    guesses,
    hasUnlockedInSession,
    revealingRow,
    celebrateRow,
    letterStates,
    moveFocus,
    onKeyDownCell,
    onPasteCell,
    pressedKeys,
    registerGrid,
    registerInput,
    setActiveIndex,
    shake,
    solved,
    stats,
    submitGuess,
    suspendInput,
    typeLetter,
    unlockedAchievements,
    wordLength,
  } = useWordleBoard(session, {
    enabled: subScreen === 'playing' && pendingDetailId === null,
    enableSpaceKey: config.enableSpaceKey,
    enableArrowKeys: config.enableArrowKeys,
  });
  const detailId = revealingRow === null ? pendingDetailId : null;
  useEffect(() => {
    suspendInputRef.current = suspendInput;
  }, [suspendInput]);
  useAchievementBannersPaused(detailId !== null || collectionDetailOpen);
  const screen = wordLength === null ? 'loading' : subScreen;
  useWordlePresence({
    screen: detailId || collectionDetailOpen ? 'detail' : screen,
    connected: connectionState === 'connected',
    wordLength,
    attempts: revealingRow ?? guesses.length,
    feedback: guesses[(revealingRow ?? guesses.length) - 1]?.feedback,
    solved: solved && revealingRow === null,
    streak: stats?.currentStreak ?? 0,
  });
  const [entered, setEntered] = useState(false);
  const publishAchievements = useAchievementBanners();
  const publishedAchievements = useRef(new WeakSet<object>());

  useEffect(() => {
    if (detailId === null && restoreBoardFocus.current) {
      restoreBoardFocus.current = false;
      achievementButton.current?.focus();
    }
  }, [detailId]);

  function closeDetail() {
    restoreBoardFocus.current = true;
    setPendingDetailId(null);
  }

  useEffect(() => {
    if (screen !== 'playing' || entered) return;
    const timeout = window.setTimeout(() => setEntered(true), ENTRANCE_MS);
    return () => window.clearTimeout(timeout);
  }, [entered, screen]);

  useEffect(() => {
    if (!achievementsEnabled) return;
    const fresh = unlockedAchievements.filter(
      (achievement) => !publishedAchievements.current.has(achievement),
    );
    if (fresh.length === 0) return;

    for (const achievement of fresh) {
      publishedAchievements.current.add(achievement);
    }
    publishAchievements(
      fresh.map((achievement) => ({
        title: t('wordle:achievementUnlockedToast'),
        name: achievement.name,
        reward: t('wordle:achievementRewardXp', { xp: achievement.rewardXp }),
        rarity: achievement.rarity,
        dismissLabel: t('wordle:dismissAchievementToast'),
        action: {
          label: t('wordle:viewAchievementCta'),
          onClick: () => requestDetail(achievement.id),
        },
        icon: <AchievementIcon icon={achievement.icon} className="h-8 w-8" />,
      })),
    );
    playAchievementChime(config.enableSounds);
  }, [
    achievementsEnabled,
    config.enableSounds,
    publishAchievements,
    requestDetail,
    t,
    unlockedAchievements,
  ]);

  const keyboardRows = useMemo(
    () =>
      buildKeyboardRows(config).map((row) =>
        row.map((key) => ({
          ...key,
          style: key.style ?? FEEDBACK_COLORS[letterStates[key.id] ?? 'unused'],
        })),
      ),
    [letterStates, config],
  );
  const attemptNumber = guesses.length + (solved ? 0 : 1);

  function openAchievements() {
    suspendInput();
    transitionTo('nav-forward', () => setSubScreen('achievements'));
  }

  if (screen === 'loading') {
    return connectionState === 'error' || connectionState === 'disconnected' ? (
      <ErrorScreen message={t('common:connectionLost')} onBack={navigateHome} />
    ) : (
      <ConnectingScreen subtitleKey="connectingSubtitle" subtitleNs="wordle">
        <WordleConnectingAnimation />
      </ConnectingScreen>
    );
  }

  if (screen === 'stats') {
    return (
      <WordleStatsScreen
        appearance={appearance}
        stats={stats}
        onBack={() => transitionTo('nav-back', () => setSubScreen('playing'))}
      />
    );
  }

  if (screen === 'settings') {
    return (
      <WordleSettingsScreen
        config={config}
        onSave={onSaveConfig}
        themeAccess={
          accessToken && guildId && onSaveTheme
            ? {
                token: accessToken,
                guildId,
                theme: appearance,
                onSave: onSaveTheme,
              }
            : undefined
        }
        onBack={() => transitionTo('nav-back', () => setSubScreen('playing'))}
      />
    );
  }

  if (achievementsEnabled && screen === 'achievements') {
    return (
      <WordleAchievementsScreen
        achievements={achievements}
        onDetailOpenChange={setCollectionDetailOpen}
        showcase={
          canEditProfile
            ? { load: loadShowcase, save: saveShowcase }
            : undefined
        }
        rewards={
          canEditProfile ? { load: loadRewards, equip: equipReward } : undefined
        }
        onBack={() => transitionTo('nav-back', () => setSubScreen('playing'))}
      />
    );
  }

  if (canOpenAlbum && screen === 'album') {
    return (
      <WordleAlbumScreen
        load={loadAlbum}
        goals={userId ? { load: loadGoals, userId } : undefined}
        bingo={accessToken && guildId ? loadBingo : undefined}
        gallery={accessToken && guildId ? loadGallery : undefined}
        challenges={
          accessToken && guildId
            ? {
                achievements,
                load: loadChallenges,
                create: createChallenge,
                join: joinChallenge,
              }
            : undefined
        }
        onBack={() => transitionTo('nav-back', () => setSubScreen('playing'))}
      />
    );
  }

  const showPostWinStats = solved && revealingRow === null;
  const keyboard = (
    <Keyboard
      rows={keyboardRows}
      pressedKeys={pressedKeys}
      disabled={solved || wordLength === null || detailId !== null}
      onKey={(key) => {
        if (key === 'Enter') {
          submitGuess();
        } else if (key === 'Backspace') {
          backspace();
        } else if (key === WORDLE_FOCUS_KEYS.first) {
          moveFocus('first');
        } else if (key === WORDLE_FOCUS_KEYS.left) {
          moveFocus('left');
        } else if (key === WORDLE_FOCUS_KEYS.space) {
          moveFocus('space');
        } else if (key === WORDLE_FOCUS_KEYS.right) {
          moveFocus('right');
        } else if (key === WORDLE_FOCUS_KEYS.last) {
          moveFocus('last');
        } else {
          typeLetter(key);
        }
      }}
    />
  );

  return (
    <div
      className={`${appearance === 'christmas' ? 'wordle-christmas' : ''} relative flex flex-1 flex-col overflow-hidden bg-[radial-gradient(circle_at_top,rgba(255,176,0,0.12),transparent_30%),linear-gradient(180deg,rgba(255,255,255,0.02),transparent_20%),var(--color-marquinhos-bg)] ${!entered ? 'wordle-entering' : ''}`}
    >
      {appearance === 'christmas' && <WordleChristmasDecor />}
      <GameHeader
        titleKey="wordle.name"
        titleNs="games"
        onBack={navigateHome}
        right={
          <>
            <button
              type="button"
              className={`${backChipClass} px-3`}
              aria-label={t('wordle:statsAriaLabel')}
              title={t('wordle:statsAriaLabel')}
              onClick={() => {
                suspendInput();
                transitionTo('nav-forward', () => setSubScreen('stats'));
              }}
            >
              ▥
            </button>
            {import.meta.env.DEV && (
              <button
                type="button"
                className={backChipClass}
                title={t('wordle:testAchievementBannerAriaLabel')}
                aria-label={t('wordle:testAchievementBannerAriaLabel')}
                onClick={() => {
                  publishAchievements(
                    ACHIEVEMENT_BANNER_TEST_CASES.map(({ rarity, icon }) => ({
                      title: t('wordle:achievementUnlockedToast'),
                      name: `${t('wordle:testAchievementBannerName')} · ${t(
                        `wordle:rarity.${rarity}`,
                      )}`,
                      reward: t('wordle:achievementRewardXp', { xp: 25 }),
                      rarity,
                      dismissLabel: t('wordle:dismissAchievementToast'),
                      icon: <AchievementIcon icon={icon} className="h-8 w-8" />,
                    })),
                  );
                }}
              >
                {t('wordle:testAchievementBanner')}
              </button>
            )}
            {canOpenAlbum && (
              <button
                type="button"
                className={`${backChipClass} px-3`}
                aria-label={t('wordle:albumOpen')}
                title={t('wordle:albumOpen')}
                onClick={() => {
                  suspendInput();
                  transitionTo('nav-forward', () => setSubScreen('album'));
                }}
              >
                📖
              </button>
            )}
            {achievementsEnabled && (
              <button
                type="button"
                className={`${backChipClass} px-3`}
                ref={achievementButton}
                aria-label={t('wordle:achievementsAriaLabel')}
                title={t('wordle:achievementsAriaLabel')}
                onClick={openAchievements}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-4 w-4 fill-current"
                >
                  <path d="M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0 0 11 15.9V19H7v2h10v-2h-4v-3.1a5.01 5.01 0 0 0 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2M5 8V7h2v3.82C5.84 10.4 5 9.3 5 8m14 0c0 1.3-.84 2.4-2 2.82V7h2z" />
                </svg>
              </button>
            )}
            <button
              type="button"
              className={`${backChipClass} px-3`}
              aria-label={t('wordle:settingsAriaLabel')}
              title={t('wordle:settingsAriaLabel')}
              onClick={() => {
                suspendInput();
                transitionTo('nav-forward', () => setSubScreen('settings'));
              }}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4 fill-current"
              >
                <path d="M19.14 12.94a7.7 7.7 0 0 0 .05-.94 7.7 7.7 0 0 0-.05-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.1 7.1 0 0 0-1.62-.94L14.39 2.8a.49.49 0 0 0-.49-.4h-3.84a.49.49 0 0 0-.49.4l-.36 2.52a7.4 7.4 0 0 0-1.62.94L5.2 5.3a.49.49 0 0 0-.61.22L2.67 8.84a.49.49 0 0 0 .12.64l2.03 1.58a7.7 7.7 0 0 0-.05.94c0 .32.02.63.05.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.12.22.38.31.61.22l2.39-.96c.5.39 1.04.7 1.62.94l.36 2.52c.04.24.24.4.49.4h3.84c.25 0 .46-.16.49-.4l.36-2.52a7.1 7.1 0 0 0 1.62-.94l2.39.96c.23.09.49 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64zM12 15.5A3.5 3.5 0 1 1 12 8a3.5 3.5 0 0 1 0 7.5" />
              </svg>
            </button>
          </>
        }
      />

      {error && (
        <div className="pointer-events-none absolute inset-x-0 top-20 z-20 flex justify-center px-4">
          <div className="notch-6 pointer-events-auto animate-termo-toast-in border border-marquinhos-danger/40 bg-[#1c1b1c] px-4 py-2 text-center text-sm text-marquinhos-danger shadow-[0_10px_30px_rgba(0,0,0,0.4)]">
            {error}
          </div>
        </div>
      )}

      <main
        className={`flex min-h-0 flex-1 items-stretch justify-center p-2 sm:p-6 ${showPostWinStats ? 'overflow-y-auto sm:items-start' : 'overflow-hidden sm:items-center sm:overflow-y-auto'}`}
      >
        <ViewTransition name="game-panel">
          <div
            className={`${appearance === 'christmas' ? 'wordle-christmas-panel' : ''} notch-8 flex w-full flex-col gap-3 ${showPostWinStats ? 'h-fit shrink-0 pb-20' : 'flex-1'} border border-marquinhos-border bg-[#1c1b1c] px-2 py-3 shadow-[0_20px_40px_rgba(0,0,0,0.35)] sm:w-fit sm:min-w-135 sm:flex-none sm:gap-4 sm:px-6 sm:py-6`}
          >
            {appearance === 'christmas' && <WordleChristmasTrim />}
            {solved && revealingRow === null && (
              <div className="notch-6 animate-termo-toast-in flex flex-wrap items-center justify-between gap-3 border border-marquinhos-border bg-black/25 px-4 py-3">
                <div className="text-sm font-semibold text-marquinhos-text">
                  {t('wordle:solved', { count: guesses.length })}
                </div>
                <div className="flex items-center gap-2">
                  {achievementsEnabled &&
                    (hasUnlockedInSession ||
                      achievements.some(
                        (item) => item.unlockedAt !== null,
                      )) && (
                      <button
                        type="button"
                        onClick={openAchievements}
                        className="notch-4 border border-marquinhos-accent/60 bg-marquinhos-accent/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-marquinhos-accent transition-colors hover:bg-marquinhos-accent/25"
                      >
                        {t('wordle:viewAchievementsCta')}
                      </button>
                    )}
                  <div
                    className="rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em]"
                    style={{
                      borderColor: `${FEEDBACK_COLORS.correct.bg}80`,
                      backgroundColor: `${FEEDBACK_COLORS.correct.bg}26`,
                      color: '#98d68f',
                    }}
                  >
                    {t('wordle:solvedBadge')}
                  </div>
                </div>
              </div>
            )}

            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 sm:flex-none">
              <div
                ref={registerGrid}
                className="scrollbar-hide flex min-h-0 flex-initial flex-col gap-1.5 overflow-x-hidden overflow-y-auto px-1.5 py-1 sm:max-h-[42vh] sm:flex-none sm:gap-2"
              >
                {guesses.map((row, index) => (
                  <GuessRow
                    key={index}
                    row={row}
                    rowIndex={index}
                    motion={
                      index === revealingRow
                        ? 'flip'
                        : index === celebrateRow
                          ? 'bounce'
                          : undefined
                    }
                  />
                ))}
                {!solved && wordLength !== null && (
                  <CurrentRow
                    letters={currentLetters}
                    activeIndex={activeIndex}
                    wordLength={wordLength}
                    orderOffset={guesses.length * wordLength}
                    shake={shake}
                    disabled={
                      solved || wordLength === null || detailId !== null
                    }
                    registerInput={registerInput}
                    onFocusCell={setActiveIndex}
                    onKeyDownCell={onKeyDownCell}
                    onPasteCell={onPasteCell}
                  />
                )}
              </div>

              {wordLength !== null && (
                <div className="termo-progress notch-4 border border-marquinhos-border bg-black/20 px-3 py-1.5 text-[11px] uppercase tracking-[0.24em] text-marquinhos-text-dim">
                  {t('wordle:progress', {
                    letters: wordLength,
                    attempt: attemptNumber,
                  })}
                </div>
              )}
            </div>

            {appearance === 'christmas' && !showPostWinStats && (
              <WordleChristmasPocket />
            )}
            {showPostWinStats ? (
              <div
                className={`flex min-w-0 flex-col gap-3 sm:w-122 sm:gap-4 ${appearance === 'christmas' ? 'wordle-christmas-results' : ''}`}
              >
                <WordleReview
                  key={guesses.map((row) => row.guess).join('-')}
                  guesses={guesses}
                />
                <WordleStatsPanel stats={stats} />
              </div>
            ) : (
              <div className="hidden sm:contents">{keyboard}</div>
            )}

            {(connectionState === 'disconnected' ||
              connectionState === 'error') && (
              <div className="notch-6 border border-marquinhos-danger/40 bg-marquinhos-danger/10 p-3 text-center text-sm text-marquinhos-danger">
                {t('common:connectionLost')}
              </div>
            )}
          </div>
        </ViewTransition>
      </main>

      {!showPostWinStats && <div className="pb-16 sm:hidden">{keyboard}</div>}
      {detailId !== null && (
        <WordleAchievementDetail
          key={detailId}
          achievementId={detailId}
          achievements={achievements}
          onClose={closeDetail}
        />
      )}
    </div>
  );
}
