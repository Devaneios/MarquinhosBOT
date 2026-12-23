import { computeFeedback } from '@marquinhos/domain/games/wordle/feedback';
import { stripDiacritics } from '@marquinhos/domain/shared/text/stripDiacritics';

export function normalizeWord(word: string) {
  return stripDiacritics(word.trim().toLowerCase());
}

/** Load the static reference lists only on demand. Never fetch the daily answer. */
export async function loadReviewBank(answer: string) {
  const { default: words } =
    answer.length === 5
      ? await import('virtual:wordle-review-5')
      : await import('virtual:wordle-review-6');
  const spellings = new Map<string, string>();
  for (const word of words) {
    const key = normalizeWord(word);
    if (!spellings.has(key)) spellings.set(key, word);
  }
  spellings.set(normalizeWord(answer), answer);
  return spellings;
}

/** Replay normalized guesses against distinct spellings, ignoring draw history. */
export function reviewGame(
  answers: readonly string[],
  answer: string,
  guesses: readonly string[],
) {
  let remaining = answers;
  const rows = guesses.map((guess) => {
    const before = remaining.length;
    const feedback = computeFeedback(guess, answer);
    remaining = remaining.filter((word) =>
      computeFeedback(guess, word).every((state, i) => state === feedback[i]),
    );
    return { guess, feedback, before, remaining };
  });
  const uniqueAt = rows.findIndex((row) => row.remaining.length === 1);
  return {
    rows,
    extra: uniqueAt < 0 ? 0 : Math.max(0, rows.length - uniqueAt - 2),
  };
}
