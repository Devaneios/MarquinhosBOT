import { describe, expect, it } from 'bun:test';
import sharp from 'sharp';
import {
  buildKeyboardImage,
  buildResultImage,
  buildTermoLeaderboardImage,
  buildWordHiddenPreviewImage,
} from '../src/ui/screens/termo';

describe('Terminhos leaderboard appearance', () => {
  it('renders both themes with the same width and a distinct Christmas composition', async () => {
    const entries = [1, 2, 3, 4].map((rank) => ({
      rank,
      displayName: `Player ${rank}`,
      attempts: rank,
      solved: true,
      streak: 12,
    }));
    const standard = await buildTermoLeaderboardImage(entries, 'daily', 15);
    const christmas = await buildTermoLeaderboardImage(entries, 'daily', 15, {
      appearance: 'christmas',
    });
    expect((await sharp(standard).metadata()).width).toBe(480);
    expect((await sharp(christmas).metadata()).width).toBe(480);
    expect(christmas.equals(standard)).toBe(false);
  });

  it('renders Christmas without a podium when the ranking is empty', async () => {
    const image = await buildTermoLeaderboardImage([], 'daily', 0, {
      appearance: 'christmas',
    });
    expect((await sharp(image).metadata()).width).toBe(480);
  });

  it('keeps the first and last result rows clear of the Christmas frame', async () => {
    const rows = Array.from({ length: 6 }, () => ({
      guess: 'noite',
      feedback: ['correct', 'present', 'absent', 'absent', 'correct'] as (
        'correct' | 'present' | 'absent'
      )[],
    }));
    const standard = await buildResultImage(rows);
    const festive = await buildResultImage(rows, { appearance: 'christmas' });
    async function edgeTiles(image: Buffer, bottom: number) {
      const { height } = await sharp(image).metadata();
      const top = height - bottom - (6 * 36 - 4);
      // Compare opaque tile interiors, excluding rounded corners and gaps.
      return Promise.all(
        [top, top + 5 * 36].flatMap((y) =>
          [14, 14 + 4 * 36].map((x) =>
            sharp(image)
              .extract({ left: x + 1, top: y + 5, width: 30, height: 22 })
              .removeAlpha()
              .raw()
              .toBuffer(),
          ),
        ),
      );
    }
    expect(await edgeTiles(festive, 16)).toEqual(await edgeTiles(standard, 17));
  });

  it('applies the appearance to game images while retaining their widths', async () => {
    const guesses = [
      {
        guess: 'noite',
        feedback: [
          'correct',
          'present',
          'absent',
          'absent',
          'correct',
        ] as const,
      },
    ];
    const rows = guesses.map((row) => ({
      ...row,
      feedback: [...row.feedback],
    }));
    const [normal, christmas, result, preview] = await Promise.all([
      buildKeyboardImage(rows, 5),
      buildKeyboardImage(rows, 5, { appearance: 'christmas' }),
      buildResultImage(rows, { appearance: 'christmas' }),
      buildWordHiddenPreviewImage(5, { appearance: 'christmas' }),
    ]);
    expect(normal.equals(christmas)).toBe(false);
    expect((await sharp(christmas).metadata()).width).toBe(360);
    expect((await sharp(result).metadata()).width).toBe(204);
    expect((await sharp(preview).metadata()).width).toBe(204);
  });
});
