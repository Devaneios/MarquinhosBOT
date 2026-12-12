import type { WordleAchievementStatus } from '@marquinhos/contracts/wordle';
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { AchievementIcon } from './AchievementIcon';
import { WordlePatternDisplay } from './WordlePatternDisplay';
import { collectionMembers, RARITY_CLASSES } from './wordleAchievementAlbum';

function formatHoldersPercent(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
function formatUnlockedDate(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString('pt-BR');
}

/** Modal detail with contained keyboard focus. Restores the opener if it remains mounted. */
export function WordleAchievementDetail({
  achievementId,
  achievements,
  onClose,
}: {
  achievementId: string;
  achievements: WordleAchievementStatus[];
  onClose: () => void;
}) {
  const { t } = useTranslation(['wordle', 'common']);
  const [currentId, setCurrentId] = useState(achievementId);
  const [trail, setTrail] = useState<string[]>([]);
  const sheetRef = useRef<HTMLDivElement>(null);
  const memberButtons = useRef(new Map<string, HTMLButtonElement>());
  const restoreMember = useRef<string | null>(null);
  const openerRef = useRef(document.activeElement);
  const close = useEffectEvent(onClose);
  useEffect(() => {
    const opener = openerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKeyDown(event: KeyboardEvent) {
      // Keep board shortcuts from observing any modal interaction.
      event.stopPropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
      if (event.key !== 'Tab') return;
      const focusables = [
        ...(sheetRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex="0"]',
        ) ?? []),
      ];
      const first = focusables[0];
      const last = focusables.at(-1);
      if (!first || !last) {
        event.preventDefault();
        sheetRef.current?.focus();
        return;
      }
      if (
        event.shiftKey &&
        (document.activeElement === first ||
          document.activeElement === sheetRef.current ||
          !sheetRef.current?.contains(document.activeElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          !sheetRef.current?.contains(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = previousOverflow;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  useLayoutEffect(() => {
    const memberId = restoreMember.current;
    restoreMember.current = null;
    const member = memberId ? memberButtons.current.get(memberId) : null;
    if (member) member.focus();
    else sheetRef.current?.focus();
  }, [currentId]);
  function goBack() {
    const previous = trail.at(-1);
    if (!previous) return;
    restoreMember.current = currentId;
    setTrail((items) => items.slice(0, -1));
    setCurrentId(previous);
  }
  const selectedAchievement = achievements.find(
    (item) => item.id === currentId,
  );
  useEffect(() => {
    if (!selectedAchievement) close();
  }, [selectedAchievement]);
  if (!selectedAchievement) return null;
  const isUnlocked = selectedAchievement.unlockedAt !== null;
  const hidden = selectedAchievement.hidden ?? false;
  const family = selectedAchievement.family || 'wordle';
  const isDrawing =
    Boolean(selectedAchievement.patternPreview) ||
    ['letters', 'digits', 'tetrominoes', 'shapes', 'gestures'].includes(family);
  const progress = selectedAchievement.progress ?? null;
  const holdersPercent = selectedAchievement.holdersPercent ?? null;
  const isSecretMasked = hidden && !isUnlocked;
  const displayIcon = isSecretMasked ? '❔' : selectedAchievement.icon;
  const displayName = isSecretMasked
    ? t('wordle:secretAchievementTitle')
    : selectedAchievement.name;
  const displayDescription = isSecretMasked
    ? t('wordle:secretAchievementDescription')
    : selectedAchievement.description;
  const progressPercent =
    progress && progress.target > 0
      ? Math.min(100, Math.round((progress.current / progress.target) * 100))
      : 0;
  const members = collectionMembers(selectedAchievement.id, achievements);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wordle-achievement-detail-title"
      className="fixed inset-0 z-30 flex items-end justify-center bg-black/70 p-4 sm:items-center"
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        className="termo-achievement-sheet notch-8 flex max-h-[90dvh] w-full max-w-md flex-col gap-4 overflow-y-auto border border-marquinhos-border bg-[#1c1b1c] p-5 shadow-[0_20px_40px_rgba(0,0,0,0.6)]"
        onClick={(event) => event.stopPropagation()}
      >
        {trail.length > 0 && (
          <button
            type="button"
            className="self-start text-xs text-marquinhos-accent"
            onClick={goBack}
          >
            {t('wordle:backToCollection')}
          </button>
        )}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="termo-achievement-badge flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-marquinhos-border bg-black/40 text-2xl"
            >
              <AchievementIcon
                icon={displayIcon}
                className={`h-16 w-16 ${!isUnlocked ? 'grayscale' : ''}`}
              />
            </span>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-marquinhos-text-dim">
                {t('wordle:detailSheetTitle')}
              </span>
              <h3
                id="wordle-achievement-detail-title"
                className="font-pixel text-base text-marquinhos-text"
              >
                {displayName}
              </h3>
            </div>
          </div>
          <button
            type="button"
            aria-label={t('wordle:closeAchievementDetail')}
            onClick={onClose}
            className="rounded px-2 py-1 text-sm text-marquinhos-text-dim hover:text-marquinhos-text"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded border border-marquinhos-border bg-black/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-marquinhos-text-dim">
            {t(`wordle:families.${family}`, { defaultValue: family })}
          </span>
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${RARITY_CLASSES[selectedAchievement.rarity]}`}
          >
            {t(`wordle:rarity.${selectedAchievement.rarity}`)}
          </span>
          {hidden && (
            <span className="rounded-full border border-marquinhos-accent/40 bg-marquinhos-accent/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-marquinhos-accent">
              {t('wordle:secretBadge')}
            </span>
          )}
          <span className="font-pixel text-xs text-marquinhos-accent">
            {t('wordle:achievementRewardXp', {
              xp: selectedAchievement.rewardXp,
            })}
          </span>
        </div>

        <p className="text-sm leading-6 text-marquinhos-text">
          {displayDescription}
        </p>

        {!isSecretMasked &&
          (isDrawing || selectedAchievement.matchEvidence) && (
            <WordlePatternDisplay
              key={selectedAchievement.id}
              preview={selectedAchievement.patternPreview}
              evidence={isUnlocked ? selectedAchievement.matchEvidence : null}
              unlocked={isUnlocked}
            />
          )}

        {!isSecretMasked && progress !== null && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs text-marquinhos-text-dim">
              <span>{t('wordle:achievementsTitle')}</span>
              <span className="font-mono">
                {t('wordle:achievementProgressLabel', {
                  current: progress.current,
                  target: progress.target,
                })}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={displayName}
              aria-valuenow={progress.current}
              aria-valuemin={0}
              aria-valuemax={progress.target}
              className="h-2.5 w-full overflow-hidden rounded-full bg-black/40"
            >
              <div
                className="h-full rounded-full bg-marquinhos-accent transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {members.length > 0 && !isSecretMasked && (
          <section className="flex flex-col gap-2">
            <h4 className="text-xs font-bold text-marquinhos-text">
              {t('wordle:collectionMembers')}
            </h4>
            {progress && (
              <p className="text-xs text-marquinhos-text-dim">
                {t('wordle:collectionTarget', {
                  target: progress.target,
                  total: members.length,
                })}
              </p>
            )}
            <ul className="grid grid-cols-3 gap-2">
              {members.map((member) => (
                <li key={member.id}>
                  <button
                    ref={(node) => {
                      if (node) memberButtons.current.set(member.id, node);
                      else memberButtons.current.delete(member.id);
                    }}
                    type="button"
                    onClick={() => {
                      setTrail((previous) => [
                        ...previous,
                        selectedAchievement.id,
                      ]);
                      setCurrentId(member.id);
                    }}
                    className="flex w-full flex-col items-center gap-2 border border-marquinhos-border bg-black/20 p-2 text-center text-xs text-marquinhos-text"
                  >
                    <AchievementIcon
                      icon={
                        member.hidden && !member.unlockedAt ? '❔' : member.icon
                      }
                      className={`h-8 w-8 ${!member.unlockedAt ? 'grayscale' : ''}`}
                    />
                    <span>
                      {member.hidden && !member.unlockedAt
                        ? t('wordle:secretAchievementTitle')
                        : member.name}
                    </span>
                    <span>
                      {t(
                        member.unlockedAt
                          ? 'wordle:achievementUnlocked'
                          : 'wordle:achievementLocked',
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-marquinhos-border/60 pt-3 text-xs">
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
              isUnlocked
                ? 'border-marquinhos-green/50 bg-marquinhos-green/15 text-marquinhos-green'
                : 'border-marquinhos-border bg-black/30 text-marquinhos-text-dim'
            }`}
          >
            {selectedAchievement.unlockedAt
              ? t('wordle:unlockedAtLabel', {
                  date: formatUnlockedDate(selectedAchievement.unlockedAt),
                })
              : t('wordle:achievementLocked')}
          </span>

          {holdersPercent !== null && (
            <span className="rounded border border-marquinhos-border/70 bg-black/30 px-2 py-0.5 text-[10px] text-marquinhos-text-dim">
              {t('wordle:holdersPercent', {
                percent: formatHoldersPercent(holdersPercent),
              })}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
