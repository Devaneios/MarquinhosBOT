import type { GuessRow, WordleTheme } from '@marquinhos/contracts/wordle';
import sharp from 'sharp';
import {
  buildCrosswordLayout,
  resultSummaryPanel,
  termoAchievementDetailCard,
  termoAchievementsCard,
  termoCrosswordCard,
  termoKeyboardCard,
  termoLeaderboardCard,
  termoResultCard,
  wordPreviewCard,
  type DailyEntry,
  type LeaderboardPeriod,
  type RankedEntry,
  type TermoAchievementDetailInput,
  type TermoAchievementsCardInput,
  type TermoSolvedStatus,
} from '../compounds/termo';
import {
  christmasGameCard,
  christmasTheme,
} from '../compounds/termo/christmas';
import { crosswordGrid } from '../compounds/termo/crossword-grid';
import { wordPreview } from '../compounds/termo/stats';
import { render } from '../render';
import { defaultTheme, type Theme } from '../theme';

export { type TermoSolvedStatus };

/** Render a keyboard image. Christmas decoration preserves letter feedback and key labels. */
export async function buildKeyboardImage(
  guesses: GuessRow[],
  wordLength: number,
  options?: {
    streak?: number;
    maxAttempts?: number;
    status?: TermoSolvedStatus;
    theme?: Theme;
    appearance?: WordleTheme;
  },
): Promise<Buffer> {
  const theme =
    options?.appearance === 'christmas'
      ? christmasTheme(options.theme ?? defaultTheme)
      : (options?.theme ?? defaultTheme);
  const card = termoKeyboardCard(guesses, wordLength, options, theme);
  return render([
    options?.appearance === 'christmas' ? christmasGameCard(card, 360) : card,
  ]);
}

/** Render a completed round. The caller selects the guild appearance. */
export async function buildResultImage(
  guesses: GuessRow[],
  options?: { theme?: Theme; appearance?: WordleTheme },
): Promise<Buffer> {
  const christmas = options?.appearance === 'christmas';
  const theme = christmas
    ? christmasTheme(options?.theme ?? defaultTheme)
    : (options?.theme ?? defaultTheme);
  const width = (32 + 4) * guesses[0].feedback.length + 24;
  const card = christmas
    ? resultSummaryPanel(guesses, theme)
    : termoResultCard(guesses, theme);
  return render([christmas ? christmasGameCard(card, width) : card], {
    width,
    workerMode: false,
  });
}

/** Render a visible word preview with the selected appearance. */
export async function buildWordPreviewImage(
  word: string,
  options?: { theme?: Theme },
): Promise<Buffer> {
  const theme = options?.theme ?? defaultTheme;
  return render([wordPreviewCard(word, theme)], {
    width: (32 + 4) * word.length + 24,
  });
}

/** Render the daily crossword with the selected appearance. */
export async function buildCrosswordImage(
  guesses: GuessRow[],
  answerWord: string,
  options?: { theme?: Theme; appearance?: WordleTheme },
): Promise<Buffer> {
  const christmas = options?.appearance === 'christmas';
  const theme = christmas
    ? christmasTheme(options?.theme ?? defaultTheme)
    : (options?.theme ?? defaultTheme);
  const layout = buildCrosswordLayout(answerWord, guesses);
  const cols = layout.maxCol - layout.minCol + 1;
  const width = cols * 32 + (cols - 1) * 4 + 24;
  const card = christmas
    ? crosswordGrid(layout, theme)
    : termoCrosswordCard(layout, theme);
  return render([christmas ? christmasGameCard(card, width) : card], { width });
}

/** Render a word-length preview without revealing the answer. */
export async function buildWordHiddenPreviewImage(
  wordLength: number,
  options?: { theme?: Theme; appearance?: WordleTheme },
): Promise<Buffer> {
  const christmas = options?.appearance === 'christmas';
  const theme = christmas
    ? christmasTheme(options?.theme ?? defaultTheme)
    : (options?.theme ?? defaultTheme);
  const width = (32 + 4) * wordLength + 24;
  const card = christmas
    ? wordPreview(' '.repeat(wordLength), wordLength, true, theme)
    : wordPreviewCard(' '.repeat(wordLength), theme);
  return render([christmas ? christmasGameCard(card, width) : card], { width });
}

export type { DailyEntry, LeaderboardPeriod, RankedEntry };

/** Render a 480 px leaderboard. The caller supplies the guild appearance; ranks and ties remain dynamic. */
export async function buildTermoLeaderboardImage(
  entries: (DailyEntry | RankedEntry)[],
  period: LeaderboardPeriod,
  groupStreak: number,
  options?: { theme?: Theme; appearance?: WordleTheme },
): Promise<Buffer> {
  const theme = options?.theme ?? defaultTheme;
  return render(
    [
      termoLeaderboardCard(
        entries,
        period,
        groupStreak,
        theme,
        options?.appearance,
      ),
    ],
    {
      width: 480,
    },
  );
}

export type { TermoAchievementDetailInput, TermoAchievementsCardInput };

export async function buildTermoAchievementDetailImage(
  input: TermoAchievementDetailInput,
  options?: { theme?: Theme },
): Promise<Buffer> {
  const theme = options?.theme ?? defaultTheme;
  return render([termoAchievementDetailCard(input, theme)], { width: 480 });
}

export async function buildTermoAchievementsImage(
  input: TermoAchievementsCardInput,
  options?: { theme?: Theme },
): Promise<Buffer> {
  const theme = options?.theme ?? defaultTheme;
  return render([termoAchievementsCard(input, theme)], { width: 480 });
}

export async function normalizeKeyboardBuffer(buffer: Buffer): Promise<Buffer> {
  const hex = defaultTheme.colors.bg.replace('#', '');
  const background = {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
  };
  return sharp(buffer).flatten({ background }).png().toBuffer();
}
