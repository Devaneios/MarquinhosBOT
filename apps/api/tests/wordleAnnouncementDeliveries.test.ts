import {
  achievements,
  wordleCommunityDailyPresence,
  wordleGlobalAcceptedGuesses,
  wordleGlobalAchievements,
  wordleGlobalCutovers,
  wordleGlobalDays,
  wordleGlobalSessions,
  wordleLegacyProgress,
  wordleSessions,
} from '@marquinhos/database/schema';
import { createTestDb, type TestDb } from '@marquinhos/database/testing';
import { WORDLE_ACHIEVEMENT_CATALOG } from '@marquinhos/domain/games/wordle/achievements/catalog';
import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { eq } from 'drizzle-orm';
import { WordleGlobalAnnouncementService } from '../src/modules/wordle/gameplay/wordle-global-announcement.service';
import { createTestAppConfig } from './helpers/testAppConfig';
import { createWordleTestGlobalAchievementService } from './helpers/wordleServices';

let testDb: TestDb;
let now: number;
let service: WordleGlobalAnnouncementService;
const date = '2026-12-06';
const correct = {
  guess: 'termo',
  feedback: ['correct', 'correct', 'correct', 'correct', 'correct'],
};
const drawing = {
  guess: 'terma',
  feedback: ['correct', 'correct', 'correct', 'correct', 'absent'],
};
beforeEach(async () => {
  testDb = await createTestDb();
  now = Date.parse('2026-12-06T15:00:00Z');
  service = new WordleGlobalAnnouncementService(
    testDb.db,
    createTestAppConfig({ WORDLE_ACHIEVEMENTS_ENABLED: 'true' }),
    () => now,
  );
  await testDb.db.insert(achievements).values(
    WORDLE_ACHIEVEMENT_CATALOG.map((a) => ({
      id: a.id,
      name: a.name,
      description: a.description,
      category: 'wordle',
      rarity: a.rarity,
      icon: a.icon,
      reward_xp: 1,
    })),
  );
});
afterEach(async () => {
  await testDb.drop();
});
async function seed(
  options: {
    date?: string;
    user?: string;
    solved?: boolean;
    pending?: boolean;
    guesses?: unknown[];
  } = {},
) {
  const day = options.date ?? date;
  const user = options.user ?? 'player';
  const solved = options.solved ?? true;
  const guesses = options.guesses ?? [correct];
  const sessionId = `${user}:${day}`;
  await testDb.db
    .insert(wordleGlobalDays)
    .values({ word_date: day, word: 'termo', word_length: 5, created_at: 1 })
    .onConflictDoNothing();
  await testDb.db.insert(wordleGlobalSessions).values({
    id: sessionId,
    user_id: user,
    word_date: day,
    solved,
    attempts: guesses.length,
    guesses: JSON.stringify(guesses),
    created_at: 100,
    solved_at: solved ? 120 : null,
  });
  await testDb.db.insert(wordleCommunityDailyPresence).values({
    user_id: user,
    guild_id: 'guild',
    word_date: day,
    first_seen_at: 100,
  });
  if (options.pending)
    await testDb.db.insert(wordleGlobalAcceptedGuesses).values({
      session_id: sessionId,
      user_id: user,
      word_date: day,
      attempt: guesses.length,
      accepted_at: 120,
      achievement_guild_id: 'guild',
    });
  return sessionId;
}
const claim = (wordDate = date, channelId = 'channel') =>
  service.claimDelivery('player', 'guild', wordDate, channelId, date);
const identity = (claimToken: string, wordDate = date) => ({
  userId: 'player',
  guildId: 'guild',
  wordDate,
  claimToken,
});

describe('durable win delivery', () => {
  it('permits only one concurrent writer; fences expired tokens and retains uncertain nonce/destination', async () => {
    await seed();
    const claims = await Promise.all([claim(), claim()]);
    expect(claims.filter(Boolean)).toHaveLength(1);
    const first = claims.find((value) => value !== null)!;
    expect(first.recoveryRequired).toBe(false);
    now += 120_001;
    const second = (await claim(date, 'different'))!;
    expect(second.nonce).toBe(first.nonce);
    expect(second.channelId).toBe('channel');
    expect(second.recoveryRequired).toBe(true);
    expect(
      await service.completeDelivery({
        ...identity(first.claimToken),
        messageId: 'message',
        revision: first.revision,
      }),
    ).toBe(false);
    expect(
      await service.completeDelivery({
        ...identity(second.claimToken),
        messageId: 'message',
        revision: 'wrong',
      }),
    ).toBe(false);
    expect(
      await service.completeDelivery({
        ...identity(second.claimToken),
        messageId: 'message',
        revision: second.revision,
      }),
    ).toBe(true);
    expect(await service.pendingDeliveries('guild', date)).toEqual([]);
  });
  it('updates the same original after awards arrive across midnight; acknowledging a snapshot leaves newer awards pending', async () => {
    const yesterday = '2026-12-05';
    const session = await seed({ date: yesterday });
    const first = (await claim(yesterday))!;
    await testDb.db.insert(wordleGlobalAchievements).values({
      user_id: 'player',
      achievement_id: 'wordle_v2_wins_1',
      unlocked_at: now,
      source_word_date: yesterday,
      source_session_id: session,
    });
    expect(
      await service.completeDelivery({
        ...identity(first.claimToken, yesterday),
        messageId: 'original',
        revision: first.revision,
      }),
    ).toBe(true);
    expect(await service.pendingDeliveries('guild', date)).toEqual([
      { userId: 'player', wordDate: yesterday },
    ]);
    const second = (await claim(yesterday))!;
    expect(second.messageId).toBe('original');
    expect(second.achievements.map((a) => a.id)).toEqual(['wordle_v2_wins_1']);
    expect(
      await service.completeDelivery({
        ...identity(second.claimToken, yesterday),
        messageId: 'replacement',
        revision: second.revision,
      }),
    ).toBe(false);
    expect(
      await service.completeDelivery({
        ...identity(second.claimToken, yesterday),
        messageId: 'original',
        revision: second.revision,
      }),
    ).toBe(true);
  });
  it('does not emit trophies for unsolved boards, late guild arrivals, historical legacy claims or deleted messages', async () => {
    await seed({ solved: false });
    expect(await claim()).toBeNull();
    await testDb.db
      .update(wordleGlobalSessions)
      .set({ solved: true, solved_at: 90 });
    expect(await claim()).toBeNull();
    await testDb.db.update(wordleGlobalSessions).set({ solved_at: 120 });
    expect(await service.claim('player', 'guild', date)).toBe(true);
    expect(await claim()).toBeNull();
    await seed({ user: 'other' });
    const other = (await service.claimDelivery(
      'other',
      'guild',
      date,
      'channel',
      date,
    ))!;
    expect(
      await service.releaseDelivery({
        ...identity(other.claimToken),
        userId: 'other',
        outcome: 'missing',
      }),
    ).toBe(true);
    expect(await service.pendingDeliveries('guild', date)).toEqual([]);
  });
  it('allows only proven pre-send retry without recovery and prevents legacy callers from claiming new deliveries', async () => {
    await seed();
    const first = (await claim())!;
    expect(await service.claim('player', 'guild', date)).toBe(false);
    expect(await service.unannounced('guild', date)).toEqual([]);
    expect(
      await service.releaseDelivery({
        ...identity(first.claimToken),
        outcome: 'retry',
      }),
    ).toBe(true);
    const second = (await claim())!;
    expect(second.recoveryRequired).toBe(false);
    expect(
      await service.releaseDelivery({
        ...identity(second.claimToken),
        outcome: 'uncertain',
      }),
    ).toBe(true);
    const uncertain = (await claim())!;
    expect(uncertain.recoveryRequired).toBe(true);
    expect(
      await service.releaseDelivery({
        ...identity(uncertain.claimToken),
        outcome: 'retry',
      }),
    ).toBe(true);
    // A new pre-send failure cannot erase uncertainty from an older send.
    expect((await claim())?.recoveryRequired).toBe(true);
  });
  it('keeps wins available while achievements are disabled and updates that same message after re-enabling', async () => {
    const session = await seed();
    await testDb.db.insert(wordleGlobalAchievements).values({
      user_id: 'player',
      achievement_id: 'wordle_v2_wins_1',
      unlocked_at: now,
      source_word_date: date,
      source_session_id: session,
    });
    const disabled = new WordleGlobalAnnouncementService(
      testDb.db,
      createTestAppConfig({ WORDLE_ACHIEVEMENTS_ENABLED: 'false' }),
      () => now,
    );
    const first = (await disabled.claimDelivery(
      'player',
      'guild',
      date,
      'channel',
      date,
    ))!;
    expect(first.achievements).toEqual([]);
    expect(first.guesses).toHaveLength(1);
    expect(
      await disabled.completeDelivery({
        ...identity(first.claimToken),
        messageId: 'original',
        revision: first.revision,
      }),
    ).toBe(true);
    expect(await service.pendingDeliveries('guild', date)).toEqual([
      { userId: 'player', wordDate: date },
    ]);
    const enabled = (await claim())!;
    expect(enabled.messageId).toBe('original');
    expect(enabled.revision).not.toBe(first.revision);
    expect(enabled.achievements.map((achievement) => achievement.id)).toEqual([
      'wordle_v2_wins_1',
    ]);
    expect(
      await service.completeDelivery({
        ...identity(enabled.claimToken),
        messageId: 'original',
        revision: enabled.revision,
      }),
    ).toBe(true);
    const hiddenAgain = (await disabled.claimDelivery(
      'player',
      'guild',
      date,
      'channel',
      date,
    ))!;
    expect(hiddenAgain.messageId).toBe('original');
    expect(hiddenAgain.achievements).toEqual([]);
    expect(hiddenAgain.revision).toBe(first.revision);
  });

  it('bounds the recovery window to today and six previous dates', async () => {
    await seed({ date: '2026-11-29' });
    await seed({ date: '2026-11-30' });
    expect(await service.pendingDeliveries('guild', date)).toEqual([
      { userId: 'player', wordDate: '2026-11-30' },
    ]);
    expect(await claim('2026-11-29')).toBeNull();
  });
});

describe('award attribution', () => {
  it('persists a pre-win drawing on its own session and includes it when that session wins', async () => {
    const session = await seed({
      solved: false,
      pending: true,
      guesses: [drawing],
    });
    const awards = createWordleTestGlobalAchievementService(
      () => now,
      testDb.db,
    );
    await awards.checkAndAward('player', 'guild');
    const [unlock] = await testDb.db
      .select()
      .from(wordleGlobalAchievements)
      .where(
        eq(
          wordleGlobalAchievements.achievement_id,
          'wordle_v2_pattern_tetromino_i',
        ),
      );
    expect(unlock).toMatchObject({
      source_word_date: date,
      source_session_id: session,
    });
    expect(await claim()).toBeNull();
    await testDb.db.update(wordleGlobalSessions).set({
      solved: true,
      solved_at: 130,
      attempts: 2,
      guesses: JSON.stringify([drawing, correct]),
    });
    await awards.checkAndAward('player', 'guild');
    expect((await claim())?.achievements.map((a) => a.id)).toContain(
      'wordle_v2_pattern_tetromino_i',
    );
  });
  it('does not attribute recovered old drawings or lifetime feats to a current pending game', async () => {
    await seed({ date: '2026-12-05', guesses: [drawing, correct] });
    const current = await seed({ pending: true });
    const awards = createWordleTestGlobalAchievementService(
      () => now,
      testDb.db,
    );
    await awards.checkAndAward('player', 'guild');
    const rows = await testDb.db.select().from(wordleGlobalAchievements);
    expect(
      rows.find((a) => a.achievement_id === 'wordle_v2_pattern_tetromino_i')
        ?.source_session_id,
    ).toBeNull();
    expect(
      rows.find((a) => a.achievement_id === 'wordle_v2_wins_1')
        ?.source_session_id,
    ).toBeNull();
    expect(
      rows.find((a) => a.achievement_id === 'wordle_v2_solved_exactly_1')
        ?.source_session_id,
    ).toBe(current);
    const before = rows.find(
      (a) => a.achievement_id === 'wordle_v2_pattern_tetromino_i',
    );
    await awards.checkAndAward('player', 'guild');
    expect(
      (await testDb.db.select().from(wordleGlobalAchievements)).find(
        (a) => a.achievement_id === before?.achievement_id,
      ),
    ).toEqual(before);
  });
  it('attributes a delayed award to its pending historical session without moving it to a newer win', async () => {
    const source = await seed({
      date: '2026-12-05',
      pending: true,
      guesses: [drawing, correct],
    });
    await seed({ pending: true });
    await createWordleTestGlobalAchievementService(
      () => now,
      testDb.db,
    ).checkAndAward('player', 'guild');
    const rows = await testDb.db.select().from(wordleGlobalAchievements);
    expect(
      rows.find((a) => a.achievement_id === 'wordle_v2_pattern_tetromino_i')
        ?.source_session_id,
    ).toBe(source);
    expect((await claim())?.achievements.map((a) => a.id)).not.toContain(
      'wordle_v2_pattern_tetromino_i',
    );
    expect(
      (await claim('2026-12-05'))?.achievements.map((a) => a.id),
    ).toContain('wordle_v2_pattern_tetromino_i');
  });
  it('uses preserved multi-guild session counts and carried streaks in the current-day counterfactual', async () => {
    await testDb.db.insert(wordleGlobalCutovers).values({
      id: 'global-only-v003',
      cutover_date: date,
      completed_at: 1,
      source_digest: 'a'.repeat(64),
      source_tag: 'v0.0.3',
      verified_at: 1,
    });
    for (let n = 0; n < 6; n++)
      await testDb.db.insert(wordleSessions).values({
        id: `legacy-${n}`,
        guild_id: `guild-${n}`,
        user_id: 'player',
        word_date: '2026-12-05',
        solved: true,
        attempts: 1,
        guesses: JSON.stringify([correct]),
        created_at: 1,
      });
    await testDb.db.insert(wordleLegacyProgress).values({
      user_id: 'player',
      current_streak: 6,
      best_streak: 6,
      last_solved_date: '2026-12-05',
      cutover_date: date,
    });
    const source = await seed({ pending: true });
    await createWordleTestGlobalAchievementService(
      () => now,
      testDb.db,
    ).checkAndAward('player', 'guild');
    const rows = await testDb.db.select().from(wordleGlobalAchievements);
    expect(
      rows.find((a) => a.achievement_id === 'wordle_v2_played_7')
        ?.source_session_id,
    ).toBe(source);
    expect(
      rows.find((a) => a.achievement_id === 'wordle_v2_streak_7')
        ?.source_session_id,
    ).toBe(source);
    expect(
      rows.find((a) => a.achievement_id === 'wordle_v2_streak_3')
        ?.source_session_id,
    ).toBeNull();
  });
});
