import { computeFeedback } from '@marquinhos/domain/games/wordle/feedback';
import { stripDiacritics } from '@marquinhos/domain/shared/text/stripDiacritics';

export function normalizeWord(word: string) {
  return stripDiacritics(word.trim().toLowerCase());
}

/** Load the static reference lists only on demand. Never fetch the daily answer. */
export async function loadReviewBank(answer: string) {
  const { default: list } =
    answer.length === 5
      ? await import('virtual:wordle-review-5')
      : await import('virtual:wordle-review-6');
  const answers = [
    ...new Set([...list.answers.map(normalizeWord), normalizeWord(answer)]),
  ];
  return {
    answers,
    valid: new Set([...answers, ...list.extra.map(normalizeWord)]),
  };
}

/** Replay normalized guesses with equal weight per distinct spelling, ignoring draw history. */
export function reviewGame(
  answers: readonly string[],
  answer: string,
  guesses: readonly string[],
) {
  let remaining = answers;
  const rows = guesses.map((guess) => {
    const before = remaining.length;
    const feedback = computeFeedback(guess, answer);
    const pattern = feedback.join('');
    const groups = new Map<string, number>();
    remaining = remaining.filter((word) => {
      const key = computeFeedback(guess, word).join('');
      groups.set(key, (groups.get(key) ?? 0) + 1);
      return key === pattern;
    });
    // A group of size n leaves n possibilities for each of its n answers.
    let total = 0;
    for (const size of groups.values()) total += size * size;
    return {
      guess,
      feedback,
      before,
      after: remaining.length,
      expectedReduction: 1 - total / (before * before),
    };
  });
  const best = rows.reduce<(typeof rows)[number] | undefined>(
    (best, row) =>
      row.expectedReduction > (best?.expectedReduction ?? 0) ? row : best,
    undefined,
  );
  const uniqueAt = rows.findIndex((row) => row.after === 1);
  return {
    rows,
    best,
    extra: uniqueAt < 0 ? 0 : Math.max(0, rows.length - uniqueAt - 2),
  };
}
