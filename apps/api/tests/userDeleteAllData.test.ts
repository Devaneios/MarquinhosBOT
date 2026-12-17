import { db } from '@marquinhos/database/client';
import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { TokenCipherService } from 'common/crypto';
import { randomUUID } from 'crypto';
import { sql } from 'drizzle-orm';
import { DiscordService } from 'integrations/discord/discord.service';
import { LastfmService } from 'integrations/lastfm/lastfm.service';
import { SpotifyService } from 'integrations/spotify/spotify.service';
import { UserService } from 'modules/user/user.service';
import { createTestAppConfig } from './helpers/testAppConfig';
import { installWordleAchievementCatalog } from './helpers/wordleAchievementCatalog';
import { createWordleTestAchievementService } from './helpers/wordleServices';

const RUN = randomUUID();
const USER = `delete-me-${RUN}`;
const OTHER = `keep-me-${RUN}`;
let restoreCatalog: (() => Promise<void>) | undefined;
const config = createTestAppConfig();
const userService = new UserService(
  db,
  new DiscordService(config),
  new LastfmService(db, config),
  new SpotifyService(config),
  new TokenCipherService(config),
);
beforeAll(async () => {
  restoreCatalog = await installWordleAchievementCatalog();
});

async function count(
  table: string,
  column: string,
  value: string,
): Promise<number> {
  const [row] = await db.execute<{ n: number }>(
    sql`SELECT COUNT(*)::int AS n FROM ${sql.identifier(table)} WHERE ${sql.identifier(column)} = ${value}`,
  );
  return row!.n;
}

async function seed(userId: string) {
  const now = Date.now();
  await db.execute(sql`INSERT INTO users (id) VALUES (${userId})`);
  await db.execute(
    sql`INSERT INTO user_levels (user_id, guild_id) VALUES (${userId}, 'g')`,
  );
  await db.execute(
    sql`INSERT INTO wordle_days (guild_id, word_date, is_legacy, created_at)
        VALUES ('g', '2026-09-24', true, ${now}) ON CONFLICT DO NOTHING`,
  );
  await db.execute(
    sql`INSERT INTO wordle_sessions (id, user_id, guild_id, word_date, created_at)
        VALUES (${`ws-${userId}`}, ${userId}, 'g', '2026-09-24', ${now})`,
  );
  await db.execute(sql`INSERT INTO wordle_streaks
    (user_id, guild_id, current_streak, max_streak, last_solved_date)
    VALUES (${userId}, 'g', 4, 12, '2026-09-23')`);
  await db.execute(sql`INSERT INTO user_achievements
    (user_id, guild_id, achievement_id, unlocked_at)
    VALUES (${userId}, 'g', 'wordle_v2_wins_1', ${now})`);
  await db.execute(
    sql`INSERT INTO wordle_drafts (user_id, guild_id, word_date, row_index, cells, active_index, revision, updated_at)
        VALUES (${userId}, 'g', '2026-09-24', 0, '["t", "", "r", "", "o"]'::jsonb, 2, 1, ${now})`,
  );
  await db.execute(sql`INSERT INTO wordle_global_days
    (word_date, word, word_length, created_at) VALUES ('2026-09-24', 'termo', 5, ${now})
    ON CONFLICT (word_date) DO NOTHING`);
  await db.execute(sql`INSERT INTO wordle_used_words (word, used_at)
    VALUES (${`preserved-${RUN}`}, ${now}) ON CONFLICT (word) DO NOTHING`);
  await db.execute(sql`INSERT INTO wordle_global_sessions
    (id, user_id, word_date, created_at) VALUES (${`global-${userId}`}, ${userId}, '2026-09-24', ${now})`);
  await db.execute(
    sql`INSERT INTO wordle_global_accepted_guesses (session_id, user_id, word_date, attempt, accepted_at) VALUES (${`global-${userId}`}, ${userId}, '2026-09-24', 1, ${now})`,
  );
  await db.execute(sql`INSERT INTO wordle_global_drafts
    (user_id, word_date, row_index, cells, active_index, revision, updated_at)
    VALUES (${userId}, '2026-09-24', 0, '["", "", "", "", ""]'::jsonb, 0, 1, ${now})`);
  await db.execute(sql`INSERT INTO wordle_legacy_progress
    (user_id, current_streak, best_streak, last_solved_date, cutover_date)
    VALUES (${userId}, 4, 12, '2026-09-23', '2026-09-24')`);
  await db.execute(sql`INSERT INTO wordle_community_participation
    (guild_id, user_id, first_seen_at, last_seen_at) VALUES ('g', ${userId}, ${now}, ${now})`);
  await db.execute(sql`INSERT INTO wordle_community_daily_presence
    (guild_id, user_id, word_date, first_seen_at) VALUES ('g', ${userId}, '2026-09-24', ${now})`);
  await db.execute(sql`INSERT INTO wordle_community_win_announcements
    (guild_id, user_id, word_date, announced_at)
    VALUES ('g', ${userId}, '2026-09-24', ${now})`);
  await db.execute(sql`INSERT INTO wordle_showcase
    (user_id, slot, achievement_id, updated_at) VALUES (${userId}, 1, 'wordle_v2_solve_1', ${now})`);
  await db.execute(sql`INSERT INTO wordle_global_achievements
    (user_id, achievement_id, unlocked_at) VALUES (${userId}, 'wordle_v2_solved_exactly_1', ${now})`);
  await db.execute(sql`INSERT INTO wordle_global_discoveries
    (user_id, pattern_id, session_id, discovered_at, evidence) VALUES (${userId}, 'test-pattern', ${`global-${userId}`}, ${now}, '{}'::jsonb)`);
  await db.execute(sql`INSERT INTO wordle_global_occurrences
    (user_id, word_date, pattern_id, session_id, occurred_at, evidence) VALUES (${userId}, '2026-09-24', 'test-pattern', ${`global-${userId}`}, ${now}, '{}'::jsonb)`);
  await db.execute(
    sql`INSERT INTO wordle_album_contributions (guild_id, user_id, word_date, pattern_id, occurred_at) VALUES ('g', ${userId}, '2026-09-24', 'test-pattern', ${now})`,
  );
  await db.execute(
    sql`INSERT INTO wordle_personal_rewards (user_id, reward_id, granted_at) VALUES (${userId}, 'title_alphabetist', ${now})`,
  );
  await db.execute(
    sql`INSERT INTO wordle_equipped_rewards (user_id, kind, reward_id) VALUES (${userId}, 'title', 'title_alphabetist')`,
  );
  await db.execute(
    sql`INSERT INTO wordle_community_goals (id, guild_id, target, starts_at, ends_at, status, created_at) VALUES (${`goal-${userId}`}, 'g', 1, 1, 2, 'completed', 0)`,
  );
  await db.execute(
    sql`INSERT INTO wordle_goal_awards (goal_id, user_id, granted_at) VALUES (${`goal-${userId}`}, ${userId}, ${now})`,
  );
  await db.execute(
    sql`INSERT INTO wordle_goal_contributions (goal_id, guild_id, user_id, word_date, session_id, attempt) VALUES (${`goal-${userId}`}, 'g', ${userId}, '2026-09-24', ${`global-${userId}`}, 1)`,
  );
  await db.execute(
    sql`INSERT INTO wordle_pattern_challenges (id, guild_id, creator_user_id, pattern_id, opens_at, closes_at) VALUES (${`challenge-${userId}`}, 'g', ${userId}, 'letter_a', 1, 2)`,
  );
  await db.execute(
    sql`INSERT INTO wordle_challenge_joins (challenge_id, user_id, joined_at) VALUES (${`challenge-${userId}`}, ${userId}, 1)`,
  );
  const evidence = {
    patternId: 'tetromino_i',
    color: 'present',
    origin: [0, 0],
    rotation: 0,
    cells: [
      [0, 0],
      [0, 1],
      [0, 2],
      [0, 3],
    ],
    feedback: [['present', 'present', 'present', 'present', 'absent']],
    date: '2026-09-24',
  };
  await db.execute(sql`INSERT INTO wordle_pattern_discoveries
    (user_id, guild_id, pattern_id, session_id, discovered_at, evidence)
    VALUES (${userId}, 'g', 'tetromino_i', ${`ws-${userId}`}, ${now}, ${JSON.stringify(evidence)}::jsonb)`);
  await db.execute(
    sql`INSERT INTO ai_traces (trace_id, user_id, guild_id, channel_id, content, created_at)
        VALUES (${`trace-${userId}`}, ${userId}, 'g', 'c', 'what I asked', ${now})`,
  );
  await db.execute(
    sql`INSERT INTO ai_trace_events (trace_id, seq, type, created_at)
        VALUES (${`trace-${userId}`}, 1, 'llm', ${now})`,
  );
  await db.execute(
    sql`INSERT INTO ai_thread_sessions (thread_id, guild_id, channel_id, owner_user_id, mode, created_at, last_used_at)
        VALUES (${`thread-${userId}`}, 'g', 'c', ${userId}, 'ask', ${now}, ${now})`,
  );
  await db.execute(
    sql`INSERT INTO ai_thread_items (thread_id, seq, item_json, created_at)
        VALUES (${`thread-${userId}`}, 1, '{}', ${now})`,
  );
  await db.execute(
    sql`INSERT INTO thread_subscriptions (guild_id, user_id, mode, channel_id)
        VALUES ('g', ${userId}, 'dm', 'c')`,
  );
  await db.execute(
    sql`INSERT INTO slots_stats (guild_id, user_id, spins, wins, wagered, prizes, best, multiplier)
        VALUES ('g', ${userId}, 5, 2, 100, 200, 100, 2)`,
  );
  await db.execute(
    sql`INSERT INTO blackjack_tables (guild_id, user_id, snapshot)
        VALUES ('g', ${userId}, '{}'::jsonb)`,
  );
}

// The test database is shared with other files: remove what the test leaves
// behind (the other user's rows and the day row the sessions point at).
afterAll(async () => {
  await userService.deleteAllData(OTHER);
  await db.execute(
    sql`DELETE FROM wordle_days WHERE guild_id = 'g' AND word_date = '2026-09-24'`,
  );
  await db.execute(
    sql`DELETE FROM wordle_community_goals WHERE id IN (${`goal-${USER}`}, ${`goal-${OTHER}`})`,
  );
  await db.execute(
    sql`DELETE FROM wordle_pattern_challenges WHERE id IN (${`challenge-${USER}`}, ${`challenge-${OTHER}`})`,
  );
  await restoreCatalog?.();
});

describe('UserService.deleteAllData', () => {
  it("deletes the user's stored data and leaves other users' alone", async () => {
    await seed(USER);
    await seed(OTHER);

    await userService.deleteAllData(USER);

    for (const [table, column] of [
      ['users', 'id'],
      ['user_levels', 'user_id'],
      ['wordle_sessions', 'user_id'],
      ['wordle_streaks', 'user_id'],
      ['user_achievements', 'user_id'],
      ['wordle_drafts', 'user_id'],
      ['wordle_pattern_discoveries', 'user_id'],
      ['wordle_global_sessions', 'user_id'],
      ['wordle_global_accepted_guesses', 'user_id'],
      ['wordle_global_drafts', 'user_id'],
      ['wordle_legacy_progress', 'user_id'],
      ['wordle_global_achievements', 'user_id'],
      ['wordle_global_discoveries', 'user_id'],
      ['wordle_global_occurrences', 'user_id'],
      ['wordle_album_contributions', 'user_id'],
      ['wordle_goal_contributions', 'user_id'],
      ['wordle_goal_awards', 'user_id'],
      ['wordle_challenge_joins', 'user_id'],
      ['wordle_personal_rewards', 'user_id'],
      ['wordle_equipped_rewards', 'user_id'],
      ['wordle_community_participation', 'user_id'],
      ['wordle_community_daily_presence', 'user_id'],
      ['wordle_community_win_announcements', 'user_id'],
      ['wordle_showcase', 'user_id'],
      ['ai_traces', 'user_id'],
      ['ai_thread_sessions', 'owner_user_id'],
      ['thread_subscriptions', 'user_id'],
      ['slots_stats', 'user_id'],
      ['blackjack_tables', 'user_id'],
    ] as const) {
      expect({
        table,
        mine: await count(table, column, USER),
        theirs: await count(table, column, OTHER),
      }).toEqual({ table, mine: 0, theirs: 1 });
    }
    expect(await count('ai_trace_events', 'trace_id', `trace-${USER}`)).toBe(0);
    expect(
      await count('wordle_pattern_challenges', 'creator_user_id', USER),
    ).toBe(0);
    expect(
      await count('wordle_pattern_challenges', 'id', `challenge-${USER}`),
    ).toBe(1);
    expect(await count('ai_thread_items', 'thread_id', `thread-${USER}`)).toBe(
      0,
    );
    expect(await count('ai_thread_items', 'thread_id', `thread-${OTHER}`)).toBe(
      1,
    );
    expect(await count('wordle_used_words', 'word', `preserved-${RUN}`)).toBe(
      1,
    );
    const awards = await createWordleTestAchievementService().checkAndAward(
      USER,
      'g',
    );
    expect(awards.unlockedIds).toEqual([]);
    expect(await count('user_achievements', 'user_id', USER)).toBe(0);
    expect(await count('user_levels', 'user_id', USER)).toBe(0);
  });
});
