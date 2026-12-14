import { useRichPresence } from '@/platform/discord/useRichPresence';
import type { LetterFeedback } from '@marquinhos/contracts/wordle';
import { useTranslation } from 'react-i18next';

interface Progress {
  screen:
    | 'loading'
    | 'playing'
    | 'settings'
    | 'stats'
    | 'achievements'
    | 'detail'
    | 'album';
  connected: boolean;
  wordLength: number | null;
  attempts: number;
  feedback: readonly LetterFeedback[] | undefined;
  solved: boolean;
  streak: number;
}

function describe(
  p: Progress,
  t: ReturnType<typeof useTranslation<'wordle'>>['t'],
) {
  if (p.screen !== 'playing') return t(`presence.${p.screen}`);
  if (!p.connected) return t('presence.offline');
  if (p.solved) {
    const result =
      p.attempts === 1
        ? t('presence.perfect')
        : t('presence.win', { count: p.attempts });
    return p.streak > 1
      ? t('presence.streak', { result, days: p.streak })
      : result;
  }
  const letters = p.wordLength;
  const attempt = p.attempts + 1;
  if (!p.attempts) return t('presence.first', { letters });
  const row = p.feedback;
  if (row?.length) {
    if (row.every((x) => x === 'absent'))
      return t('presence.blank', { attempt });
    if (!row.includes('absent')) return t('presence.reorder', { attempt });
    if (row.filter((x) => x !== 'correct').length === 1)
      return t('presence.close', { attempt });
  }
  return t('progress', { letters, attempt });
}

/** Publishes only revealed progress and clears the custom activity on exit. */
export function useWordlePresence(progress: Progress) {
  const { t } = useTranslation('wordle');
  const details = t('presence.title');
  const state = describe(progress, t);
  useRichPresence(details, state);
}
