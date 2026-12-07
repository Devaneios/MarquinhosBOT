import { WORDLE_ACHIEVEMENT_CATALOG } from '@marquinhos/domain/games/wordle/achievements/catalog';
import { achievementXpForRarity } from '@marquinhos/domain/games/wordle/achievements/rewards';
import { describe, expect, it } from 'bun:test';
import sharp from 'sharp';
import { buildTermoAchievementCollage } from './termoAchievementCollage';

const samples = WORDLE_ACHIEVEMENT_CATALOG.slice(0, 12).map((entry) => ({
  id: entry.id,
  name: entry.name,
  icon: entry.icon,
  rarity: entry.rarity,
  rewardXp: achievementXpForRarity(entry.rarity),
}));

describe('achievement announcement collage', () => {
  it('renders deterministic PNGs and grows to retain all twelve achievements', async () => {
    const single = await buildTermoAchievementCollage(samples.slice(0, 1));
    const few = await buildTermoAchievementCollage(samples.slice(0, 4));
    const many = await buildTermoAchievementCollage(samples);
    const [one, four, twelve] = await Promise.all(
      [single, few, many].map((image) => sharp(image).metadata()),
    );
    expect(one.format).toBe('png');
    expect(one.width).toBe(720);
    expect(four.width).toBe(720);
    expect(twelve.width).toBe(720);
    expect(twelve.height!).toBeGreaterThan(four.height!);
    expect(await buildTermoAchievementCollage(samples.slice(0, 4))).toEqual(
      few,
    );
  });

  it('keeps rendering when art is absent or is not an achievement resource', async () => {
    const missing = samples.map((entry) => ({
      ...entry,
      icon: '/achievements/missing.png',
      name: 'Uma conquista com nome comprido que precisa continuar legível',
    }));
    const image = await buildTermoAchievementCollage(missing);
    expect((await sharp(image).metadata()).height!).toBeGreaterThan(500);
    const unsafe = await buildTermoAchievementCollage([
      { ...samples[0]!, icon: '/achievements/../../package.json' },
    ]);
    expect((await sharp(unsafe).metadata()).format).toBe('png');
  });

  it('rejects an empty card instead of sending an empty achievement embed', async () => {
    expect(buildTermoAchievementCollage([])).rejects.toThrow();
  });
});
