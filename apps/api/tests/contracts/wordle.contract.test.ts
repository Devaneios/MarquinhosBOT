import * as wordleAdmin from '@marquinhos/contracts/http/routes/wordle/admin';
import * as wordleCommunity from '@marquinhos/contracts/http/routes/wordle/community';
import * as wordleDeliveries from '@marquinhos/contracts/http/routes/wordle/deliveries';
import * as wordleGameplay from '@marquinhos/contracts/http/routes/wordle/gameplay';
import * as wordleNotifications from '@marquinhos/contracts/http/routes/wordle/notifications';
import * as wordleProgression from '@marquinhos/contracts/http/routes/wordle/progression';
import { db } from '@marquinhos/database/client';
import {
  achievements,
  wordleCommunityDailyPresence,
  wordleGlobalAchievements,
  wordleGlobalDays,
  wordleShowcase,
} from '@marquinhos/database/schema';
import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { AppConfig } from '../../src/config/app.config';
import { WordleNotificationService } from '../../src/modules/wordle/notifications/wordle-notification.service';
import { WordleModule } from '../../src/modules/wordle/wordle.module';
import { startNestContractServer } from '../helpers/contractServer';
import { createTestAppConfig } from '../helpers/testAppConfig';
import { createWordleTestWordBankService } from '../helpers/wordleServices';

const { callContract } = await import('@marquinhos/api-client/bot');
const wordle = {
  ...wordleProgression,
  ...wordleCommunity,
  ...wordleNotifications,
  ...wordleGameplay,
  ...wordleAdmin,
  ...wordleDeliveries,
};

const guildId = `contract-${randomUUID()}`;

let server: Awaited<ReturnType<typeof startNestContractServer>>;
let validGuess = '';

beforeAll(async () => {
  server = await startNestContractServer(
    { imports: [WordleModule] },
    (builder) =>
      builder
        .overrideProvider(AppConfig)
        .useValue(createTestAppConfig({ WORDLE_ACHIEVEMENTS_ENABLED: 'true' })),
  );
  const stats = await callContract(server.http, wordle.getStats, {
    params: { guildId },
  });
  validGuess =
    [...createWordleTestWordBankService().getValidationSet()].find(
      (word) => word.length === stats.data.wordLength,
    ) ?? '';
});

afterAll(() => server.close());

describe('wordle contracts', () => {
  it('does not apply a stale bot guess to a new daily word', async () => {
    const userId = `stale-${randomUUID()}`;
    await expect(
      callContract(server.http, wordle.submitGuess, {
        body: {
          userId,
          guildId,
          guess: validGuess,
          requestId: randomUUID(),
          date: '2000-01-01',
        },
      }),
    ).rejects.toThrow();
    const session = await callContract(server.http, wordle.getUserSession, {
      params: { userId, guildId },
    });
    expect(session.data).toBeNull();
  });
  it('replays the same bot guess request after a lost HTTP response', async () => {
    const userId = `retry-${randomUUID()}`;
    const requestId = randomUUID();
    const body = {
      userId,
      guildId: `retry-guild-${randomUUID()}`,
      guess: validGuess,
      requestId,
    };
    const first = await callContract(server.http, wordle.submitGuess, { body });
    const replay = await callContract(server.http, wordle.submitGuess, {
      body,
    });
    expect(first.data.requestId).toBe(requestId);
    expect(replay.data.requestId).toBe(requestId);
    expect(replay.data.attempts).toBe(1);
    expect(replay.data.guesses).toEqual(first.data.guesses);
  });
  it('preserves the winning streak when an HTTP response is replayed', async () => {
    const stats = await callContract(server.http, wordle.getStats, {
      params: { guildId },
    });
    const [day] = await db
      .select()
      .from(wordleGlobalDays)
      .where(eq(wordleGlobalDays.word_date, stats.data.wordDate));
    if (!day) throw new Error('Missing daily word');
    const body = {
      userId: `winning-retry-${randomUUID()}`,
      guildId: `winning-retry-guild-${randomUUID()}`,
      guess: day.word,
      date: stats.data.wordDate,
      requestId: randomUUID(),
    };
    const first = await callContract(server.http, wordle.submitGuess, { body });
    const replay = await callContract(server.http, wordle.submitGuess, {
      body,
    });
    expect(first.data.solved).toBe(true);
    expect(first.data.streak).toBe(1);
    expect(replay.data.streak).toBe(first.data.streak);
  });
  it('records a bot player opening the game without submitting a guess', async () => {
    const userId = `open-${randomUUID()}`;
    await callContract(server.http, wordle.recordPresence, {
      body: { userId, guildId },
    });
    const rows = await db
      .select()
      .from(wordleCommunityDailyPresence)
      .where(
        and(
          eq(wordleCommunityDailyPresence.user_id, userId),
          eq(wordleCommunityDailyPresence.guild_id, guildId),
        ),
      );
    expect(rows).toHaveLength(1);
  });
  it('reports the daily stats for a fresh guild', async () => {
    const response = await callContract(server.http, wordle.getStats, {
      params: { guildId },
    });

    expect(response.data.playersCount).toBe(0);
    expect(response.data.wordLength).toBeGreaterThanOrEqual(5);
  });

  it('validates, submits a guess and reads the session back', async () => {
    const validation = await callContract(server.http, wordle.validateGuess, {
      params: { guildId },
      query: { guess: validGuess },
    });
    const result = await callContract(server.http, wordle.submitGuess, {
      body: { userId: 'u1', guildId, guess: validGuess },
    });
    const session = await callContract(server.http, wordle.getUserSession, {
      params: { userId: 'u1', guildId },
    });

    expect(validation.data.valid).toBe(true);
    expect(result.data.attempts).toBe(1);
    expect(result.data.feedback).toHaveLength(validGuess.length);
    expect(session.data?.user_id).toBe('u1');
    expect(session.data?.guesses.map((row) => row.guess)).toEqual([
      result.data.guess,
    ]);
  });

  it('returns a null session for a user who has not played', async () => {
    const session = await callContract(server.http, wordle.getUserSession, {
      params: { userId: 'nobody', guildId },
    });

    expect(session.data).toBeNull();
  });

  it('serves day guesses and both leaderboard shapes', async () => {
    const dayGuesses = await callContract(server.http, wordle.getDayGuesses, {
      params: { guildId },
      query: {},
    });
    const daily = await callContract(server.http, wordle.getLeaderboard, {
      params: { guildId },
      query: { period: 'daily' },
    });
    const allTime = await callContract(server.http, wordle.getLeaderboard, {
      params: { guildId },
      query: { period: 'all-time' },
    });
    const nextPage = await callContract(server.http, wordle.getLeaderboard, {
      params: { guildId },
      query: { period: 'daily', offset: 1 },
    });

    expect(dayGuesses.data?.wordLength).toBe(validGuess.length);
    expect(daily.data).toEqual([
      { userId: 'u1', attempts: 1, solved: expect.any(Boolean) },
    ]);
    expect(typeof daily.groupStreak).toBe('number');
    expect(nextPage.data).toEqual([]);
    expect(Array.isArray(allTime.data)).toBe(true);
  });

  it('ranks an earlier day when the daily leaderboard gets a date', async () => {
    const earlier = await callContract(server.http, wordle.getLeaderboard, {
      params: { guildId },
      query: { period: 'daily', date: '2020-01-01' },
    });

    expect(earlier.data).toEqual([]);
  });

  it('includes the selected achievement icons in leaderboard order', async () => {
    const id = `showcase-${randomUUID()}`;
    await db.insert(achievements).values({
      id,
      name: 'Test',
      description: 'Test',
      category: 'wordle',
      rarity: 'common',
      icon: '⭐',
    });
    await db
      .insert(wordleGlobalAchievements)
      .values({ user_id: 'u1', achievement_id: id, unlocked_at: 1 });
    await db
      .insert(wordleShowcase)
      .values({ user_id: 'u1', achievement_id: id, slot: 1, updated_at: 1 });
    const result = await callContract(server.http, wordle.getLeaderboard, {
      params: { guildId },
      query: { period: 'daily' },
    });
    expect(result.data[0]?.showcase).toEqual(['⭐']);
    const profile = await callContract(server.http, wordle.getAchievements, {
      params: { guildId, userId: 'u1' },
    });
    expect(profile.data.showcase).toEqual([id]);
  });

  it('stores and reads the channel config', async () => {
    const saved = await callContract(server.http, wordle.setConfig, {
      body: { guildId, channelId: 'channel-1' },
    });
    const config = await callContract(server.http, wordle.getConfig, {
      params: { guildId },
    });

    expect(saved.message).toBe('Configuração salva.');
    expect(config.data).toEqual({ channelId: 'channel-1' });
  });

  it('rejects one of two concurrent edits from the same empty modal', async () => {
    const guildId = randomUUID();
    const edit = (channelId: string) =>
      callContract(server.http, wordle.setConfig, {
        body: {
          guildId,
          channelId,
          nytChannelId: null,
          expected: { channelId: null, nytChannelId: null },
        },
      });
    const results = await Promise.allSettled([edit('one'), edit('two')]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({
      reason: { response: { status: 409 } },
    });
  });

  it('reserves yesterday once even across reconfiguration', async () => {
    const guildId = randomUUID();
    const save = (nytChannelId: string | null) =>
      callContract(server.http, wordle.setConfig, {
        body: { guildId, channelId: null, nytChannelId },
      });
    await save('nyt');
    const read = () =>
      callContract(server.http, wordle.getConfig, { params: { guildId } });
    expect((await read()).data).toEqual({
      channelId: null,
      nytChannelId: 'nyt',
    });
    const today = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'America/Recife',
    }).format(new Date());
    const yesterday = new Date(Date.parse(today) - 86400000)
      .toISOString()
      .slice(0, 10);
    const claim = async (channelId: string, date = yesterday) =>
      (
        await callContract(server.http, wordle.claimNytWordle, {
          body: { guildId, channelId, date },
        })
      ).data.claimed;
    expect(await claim('nyt', today)).toBe(false);
    expect(await claim('old')).toBe(false);

    const reserve = async (resend = false) =>
      (
        await callContract(server.http, wordle.claimNytWordle, {
          body: { guildId, channelId: 'nyt', date: yesterday, resend },
        })
      ).data;
    const release = async (claimId: string) =>
      (
        await callContract(server.http, wordle.releaseNytWordle, {
          body: { guildId, claimId },
        })
      ).data.released;
    const attempts = await Promise.all([reserve(), reserve()]);
    expect(attempts.map((a) => a.claimed).sort()).toEqual([false, true]);
    const token = attempts.find((a) => a.claimed)!.claimId!;
    expect(await release(token)).toBe(true);
    const next = await reserve();
    expect(next.claimed).toBe(true);
    expect(await release(token)).toBe(false);
    expect(await reserve(true)).toEqual({ claimed: true, claimId: null });
    expect(await release(next.claimId!)).toBe(false);
    expect(await claim('nyt')).toBe(false);
    await save(null);
    expect((await read()).data).toBeNull();
    await save('new');
    expect(await claim('new')).toBe(false);
  });

  it('creates a goal for a future range through the bot contract', async () => {
    const result = await callContract(server.http, wordle.createGoal, {
      body: {
        guildId,
        target: 3,
        firstDate: '2099-01-01',
        lastDate: '2099-01-02',
      },
    });
    expect(result.data).toMatchObject({
      guildId,
      target: 3,
      status: 'scheduled',
    });
  });

  it('creates a fixed community bingo card for a future range', async () => {
    const result = await callContract(server.http, wordle.createBingo, {
      body: {
        guildId,
        firstDate: '2099-01-01',
        lastDate: '2099-01-02',
        allowMulti: false,
      },
    });
    expect(result.data).toMatchObject({
      guildId,
      version: 1,
      status: 'scheduled',
      allowMulti: false,
    });
    expect(result.data.cells).toHaveLength(9);
    expect(result.data.progress.filled.filter(Boolean)).toHaveLength(0);
  });

  it('returns an empty gallery for a completed week with no entries', async () => {
    const result = await callContract(server.http, wordle.getBotGallery, {
      params: { guildId },
      query: { week: '2020-01-06' },
    });
    expect(result.data).toEqual({ weekKey: '2020-01-06', entries: [] });
  });

  it('configures, claims and settles a notification for the right community', async () => {
    const config = { channelId: 'channel', collective: true, weekly: false };
    await callContract(server.http, wordle.setNotificationConfig, {
      params: { guildId },
      body: config,
    });
    expect(
      (
        await callContract(server.http, wordle.getNotificationConfig, {
          params: { guildId },
        })
      ).data,
    ).toEqual(config);
    await new WordleNotificationService(db).enqueue(
      guildId,
      'goal',
      'goal:contract',
      { goalId: 'contract' },
      1,
    );
    const claimed = (
      await callContract(server.http, wordle.claimNotification, {
        params: { guildId },
      })
    ).data!;
    const wrong = await callContract(server.http, wordle.settleNotification, {
      params: { guildId: 'wrong' },
      body: {
        id: claimed.id,
        leaseId: claimed.leaseId,
        result: 'delivered',
        messageId: 'm',
      },
    });
    expect(wrong.data.recorded).toBe(false);
    const result = await callContract(server.http, wordle.settleNotification, {
      params: { guildId },
      body: {
        id: claimed.id,
        leaseId: claimed.leaseId,
        result: 'delivered',
        messageId: 'm',
      },
    });
    expect(result.data.recorded).toBe(true);
    await new WordleNotificationService(db).enqueue(
      guildId,
      'goal',
      'goal:uncertain',
      { goalId: 'uncertain' },
      1,
    );
    const next = (
      await callContract(server.http, wordle.claimNotification, {
        params: { guildId },
      })
    ).data!;
    await callContract(server.http, wordle.settleNotification, {
      params: { guildId },
      body: { id: next.id, leaseId: next.leaseId, result: 'ambiguous' },
    });
    expect(
      (
        await callContract(server.http, wordle.listUncertainNotifications, {
          params: { guildId },
        })
      ).data.map((entry) => entry.id),
    ).toContain(next.id);
    expect(
      (
        await callContract(server.http, wordle.resolveNotification, {
          params: { guildId },
          body: { id: next.id, result: 'found', messageId: 'discord-message' },
        })
      ).data.recorded,
    ).toBe(true);
  });

  it('claims an announcement once and reports streaks', async () => {
    const first = await callContract(server.http, wordle.markAnnounced, {
      body: { userId: 'u1', guildId },
    });
    const second = await callContract(server.http, wordle.markAnnounced, {
      body: { userId: 'u1', guildId },
    });
    const unannounced = await callContract(
      server.http,
      wordle.getUnannouncedWins,
      { params: { guildId } },
    );
    const streak = await callContract(server.http, wordle.getStreak, {
      params: { userId: 'u1', guildId },
    });

    expect(second.data.claimed).toBe(false);
    expect(typeof first.data.claimed).toBe('boolean');
    expect(unannounced.data.map((win) => win.userId)).not.toContain('u1');
    expect(streak.data.maxStreak).toBeGreaterThanOrEqual(0);
  });

  it('rejects forcing a new global word with conflict', async () => {
    await expect(
      callContract(server.http, wordle.forceNewWord, { body: { guildId } }),
    ).rejects.toMatchObject({ response: { status: 409 } });
  });

  it('replaces the global word and resets the current round in development', async () => {
    const development = await startNestContractServer(
      { imports: [WordleModule] },
      (builder) =>
        builder
          .overrideProvider(AppConfig)
          .useValue(createTestAppConfig({ NODE_ENV: 'development' })),
    );
    try {
      const userId = randomUUID();
      const { data: stats } = await callContract(
        development.http,
        wordle.getStats,
        {
          params: { guildId },
        },
      );
      const [day] = await db
        .select()
        .from(wordleGlobalDays)
        .where(eq(wordleGlobalDays.word_date, stats.wordDate));
      if (!day) throw new Error('Missing daily word');
      await callContract(development.http, wordle.submitGuess, {
        body: { userId, guildId, guess: day.word },
      });

      const { data: replacement } = await callContract(
        development.http,
        wordle.forceNewWord,
        { body: { guildId } },
      );
      expect(replacement.wordDate).toBe(day.word_date);
      expect(replacement.word).not.toBe(day.word);
      expect(replacement.stats.playersCount).toBe(0);
      const session = await callContract(
        development.http,
        wordle.getUserSession,
        {
          params: { userId, guildId },
        },
      );
      expect(session.data).toBeNull();
    } finally {
      await development.close();
    }
  });

  it('serves the word pool and the review queue', async () => {
    const { db } = await import('@marquinhos/database/client');
    const { sql } = await import('drizzle-orm');
    await db.execute(sql`TRUNCATE wordlist_review RESTART IDENTITY`);
    const pool = await callContract(
      server.http,
      wordle.getWordlistPoolStats,
      {},
    );
    const next = await callContract(server.http, wordle.getNextReviewWord, {});

    const decided = await callContract(
      server.http,
      wordle.submitReviewDecision,
      { body: { word: next.data.word ?? '', decision: 'keep' } },
    );

    expect(pool.data.total).toBe(pool.data.used + pool.data.remaining);
    expect(next.data.word).not.toBeNull();
    expect(decided.data.index).toBe(next.data.index + 1);
  }, 30_000);
});
