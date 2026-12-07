import { getAlbum } from '@marquinhos/contracts/http/routes/wordle/progression';
import {
  wordleAlbumMilestones,
  wordleCommunityDailyPresence,
  wordleGlobalOccurrences,
  wordleGlobalSessions,
  wordleNotifications,
} from '@marquinhos/database/schema';
import { createTestDb, type TestDb } from '@marquinhos/database/testing';
import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { and, eq } from 'drizzle-orm';
import type { WordleAlbumService } from '../src/modules/wordle/community/wordle-album.service';
import { WordleNotificationService } from '../src/modules/wordle/notifications/wordle-notification.service';
import {
  createWordleTestAlbumService,
  createWordleTestPresence,
} from './helpers/wordleServices';

let testDb: TestDb;
let album: WordleAlbumService;
beforeAll(async () => {
  testDb = await createTestDb();
  album = createWordleTestAlbumService(testDb.db);
});
afterAll(async () => {
  await testDb.drop();
});

describe('community album', () => {
  it('projects only same-day local presence, idempotently and independently in each community', async () => {
    await testDb.db.insert(wordleGlobalOccurrences).values({
      user_id: 'player',
      word_date: '2026-10-01',
      pattern_id: 'letter_a',
      session_id: 'session',
      occurred_at: 100,
      evidence: {},
    });
    await testDb.db.insert(wordleCommunityDailyPresence).values([
      {
        guild_id: 'a',
        user_id: 'player',
        word_date: '2026-10-01',
        first_seen_at: 1,
      },
      {
        guild_id: 'b',
        user_id: 'player',
        word_date: '2026-10-01',
        first_seen_at: 2,
      },
      {
        guild_id: 'c',
        user_id: 'player',
        word_date: '2026-10-02',
        first_seen_at: 3,
      },
    ]);
    await album.reconcile();
    await album.reconcile();
    expect(
      (await album.contributions('a')).map((entry) => entry.userId),
    ).toEqual(['player']);
    expect(
      (await album.contributions('b')).map((entry) => entry.userId),
    ).toEqual(['player']);
    expect(await album.contributions('c')).toEqual([]);
  });
  it('dates contributions by when the guess was played, not when it was evaluated', async () => {
    await testDb.db.insert(wordleGlobalSessions).values({
      id: 'draft-session',
      user_id: 'drafter',
      word_date: '2026-10-03',
      solved: true,
      solved_from_draft: true,
      solved_at: 50,
      created_at: 1,
    });
    await testDb.db.insert(wordleGlobalOccurrences).values([
      {
        user_id: 'early',
        word_date: '2026-10-03',
        pattern_id: 'letter_a',
        session_id: 'early-session',
        occurred_at: 9_000_000,
        source_at: 1_000,
        evidence: {},
      },
      {
        user_id: 'drafter',
        word_date: '2026-10-03',
        pattern_id: 'letter_a',
        session_id: 'draft-session',
        occurred_at: 8_000_000,
        evidence: {},
      },
    ]);
    await testDb.db.insert(wordleCommunityDailyPresence).values(
      ['early', 'drafter'].map((user_id) => ({
        guild_id: 'timed',
        user_id,
        word_date: '2026-10-03',
        first_seen_at: 1,
      })),
    );
    await album.reconcile('timed');
    expect(
      Object.fromEntries(
        (await album.contributions('timed')).map((entry) => [
          entry.userId,
          entry.occurredAt,
        ]),
      ),
    ).toEqual({ early: 1_000, drafter: 50_000 });
  });
  it('builds catalog pages without exposing session evidence', async () => {
    await new WordleNotificationService(testDb.db).configure('a', {
      channelId: null,
      collective: true,
      weekly: false,
    });
    await testDb.db.insert(wordleAlbumMilestones).values({
      guild_id: 'a',
      family: 'letters',
      pattern_ids: ['letter_a'],
      completed_at: 10,
      revised_at: null,
      status: 'completed',
    });
    const pages = await album.pages('a');
    expect(pages.length).toBeGreaterThan(0);
    expect(pages.some((page) => page.patternId === 'letter_a')).toBe(true);
    expect(
      pages.find((page) => page.patternId === 'letter_a')?.contributors,
    ).toEqual(['player']);
    expect(
      pages.find((page) => page.patternId === 'letter_a')?.familyMilestone
        ?.status,
    ).toBe('completed');
    expect(JSON.stringify(pages)).not.toContain('evidence');
    expect(getAlbum.response.safeParse({ data: pages }).success).toBe(true);
    await album.pages('a');
    const events = (await testDb.db.select().from(wordleNotifications)).filter(
      (row) => row.guild_id === 'a' && row.event_key === 'page:letter_a',
    );
    expect(events).toHaveLength(1);
    expect(events[0]?.eligible_at).toBe(Date.parse('2026-10-02T03:00:00Z'));
  });
  it('handles late presence and removes projections when the source is deleted', async () => {
    await createWordleTestPresence(
      testDb.db,
      'player',
      'late',
      '2026-10-01',
      4,
    );
    expect(await album.contributions('late')).toHaveLength(1);
    await testDb.db
      .delete(wordleCommunityDailyPresence)
      .where(eq(wordleCommunityDailyPresence.guild_id, 'b'));
    expect(await album.contributions('b')).toEqual([]);
    await testDb.db
      .delete(wordleGlobalOccurrences)
      .where(
        and(
          eq(wordleGlobalOccurrences.user_id, 'player'),
          eq(wordleGlobalOccurrences.pattern_id, 'letter_a'),
        ),
      );
    await new WordleNotificationService(testDb.db).configure('a', {
      channelId: 'channel',
      collective: true,
      weekly: false,
    });
    expect(
      await new WordleNotificationService(testDb.db).claim('a'),
    ).toBeNull();
    expect(await album.contributions('late')).toEqual([]);
    expect(await album.contributions('a')).toEqual([]);
    await album.reconcile();
    expect(await album.contributions('a')).toEqual([]);
  });
});
