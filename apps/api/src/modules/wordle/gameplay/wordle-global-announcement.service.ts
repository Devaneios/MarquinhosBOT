import type { GuessRow } from '@marquinhos/contracts/wordle';
import { wordleAnnouncementDeliverySchema } from '@marquinhos/contracts/wordle';
import type { Db, DbExecutor } from '@marquinhos/database/client';
import {
  wordleAnnouncementDeliveries,
  wordleCommunityDailyPresence,
  wordleCommunityWinAnnouncements,
  wordleGlobalAchievements,
  wordleGlobalSessions,
} from '@marquinhos/database/schema';
import { WORDLE_ACHIEVEMENT_CATALOG } from '@marquinhos/domain/games/wordle/achievements/catalog';
import { achievementXpForRarity } from '@marquinhos/domain/games/wordle/achievements/rewards';
import { Inject, Injectable } from '@nestjs/common';
import { AppConfig } from 'config/app.config';
import { DB } from 'database/database.tokens';
import { and, asc, eq, gt, gte, isNull, lte, sql } from 'drizzle-orm';
import { WORDLE_NOW } from 'modules/wordle/wordle.tokens';
import { createHash, randomUUID } from 'node:crypto';

// A global win belongs to every community the player was present in before
// solving, the same rule that grants first-solve credit, and each of those
// communities claims its announcement separately.
const wonIn = (guildId: string, date: string) =>
  and(
    eq(wordleCommunityDailyPresence.guild_id, guildId),
    eq(wordleCommunityDailyPresence.word_date, date),
    eq(wordleGlobalSessions.solved, true),
    lte(
      wordleCommunityDailyPresence.first_seen_at,
      wordleGlobalSessions.solved_at,
    ),
  );

@Injectable()
export class WordleGlobalAnnouncementService {
  constructor(
    @Inject(DB) private readonly database: Db,
    private readonly config: AppConfig,
    @Inject(WORDLE_NOW)
    private readonly now: () => number = Date.now,
  ) {}

  async claim(userId: string, guildId: string, date: string): Promise<boolean> {
    return this.database.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify([guildId, userId, date])}, 721))`,
      );
      const claimed = await tx.execute(sql`
      INSERT INTO ${wordleCommunityWinAnnouncements} (guild_id, user_id, word_date, announced_at)
      SELECT ${wordleCommunityDailyPresence.guild_id}, ${wordleCommunityDailyPresence.user_id}, ${wordleCommunityDailyPresence.word_date}, ${Math.floor(this.now() / 1000)}
      FROM ${wordleCommunityDailyPresence}
      INNER JOIN ${wordleGlobalSessions}
        ON ${wordleGlobalSessions.user_id} = ${wordleCommunityDailyPresence.user_id}
        AND ${wordleGlobalSessions.word_date} = ${wordleCommunityDailyPresence.word_date}
      WHERE ${wonIn(guildId, date)} AND ${wordleCommunityDailyPresence.user_id} = ${userId}
      AND NOT EXISTS (SELECT 1 FROM ${wordleAnnouncementDeliveries} WHERE ${this.identity(userId, guildId, date)})
      ON CONFLICT DO NOTHING
      RETURNING 1
    `);
      return claimed.length > 0;
    });
  }

  async unannounced(
    guildId: string,
    date: string,
  ): Promise<{ userId: string; guesses: GuessRow[]; attempts: number }[]> {
    const rows = await this.database
      .select({
        userId: wordleGlobalSessions.user_id,
        guesses: wordleGlobalSessions.guesses,
        attempts: wordleGlobalSessions.attempts,
      })
      .from(wordleCommunityDailyPresence)
      .innerJoin(
        wordleGlobalSessions,
        and(
          eq(
            wordleGlobalSessions.user_id,
            wordleCommunityDailyPresence.user_id,
          ),
          eq(
            wordleGlobalSessions.word_date,
            wordleCommunityDailyPresence.word_date,
          ),
        ),
      )
      .leftJoin(
        wordleCommunityWinAnnouncements,
        and(
          eq(
            wordleCommunityWinAnnouncements.guild_id,
            wordleCommunityDailyPresence.guild_id,
          ),
          eq(
            wordleCommunityWinAnnouncements.user_id,
            wordleCommunityDailyPresence.user_id,
          ),
          eq(
            wordleCommunityWinAnnouncements.word_date,
            wordleCommunityDailyPresence.word_date,
          ),
        ),
      )
      .where(
        and(
          wonIn(guildId, date),
          isNull(wordleCommunityWinAnnouncements.guild_id),
          sql`NOT EXISTS (SELECT 1 FROM ${wordleAnnouncementDeliveries}
            WHERE ${wordleAnnouncementDeliveries.guild_id} = ${guildId}
              AND ${wordleAnnouncementDeliveries.user_id} = ${wordleGlobalSessions.user_id}
              AND ${wordleAnnouncementDeliveries.word_date} = ${date})`,
        ),
      );
    return rows.map((row) => ({ ...row, guesses: JSON.parse(row.guesses) }));
  }

  private identity(userId: string, guildId: string, wordDate: string) {
    return and(
      eq(wordleAnnouncementDeliveries.user_id, userId),
      eq(wordleAnnouncementDeliveries.guild_id, guildId),
      eq(wordleAnnouncementDeliveries.word_date, wordDate),
    );
  }

  private async snapshot(
    exec: DbExecutor,
    userId: string,
    date: string,
    sessionId: string,
  ) {
    const enabled = this.config.wordleAchievementsEnabled;
    const awards = enabled
      ? await exec
          .select({ id: wordleGlobalAchievements.achievement_id })
          .from(wordleGlobalAchievements)
          .where(
            and(
              eq(wordleGlobalAchievements.user_id, userId),
              eq(wordleGlobalAchievements.source_word_date, date),
              eq(wordleGlobalAchievements.source_session_id, sessionId),
            ),
          )
      : [];
    const ids = new Set(awards.map((row) => row.id));
    const achievements = WORDLE_ACHIEVEMENT_CATALOG.filter((item) =>
      ids.has(item.id),
    ).map((item) => ({
      id: item.id,
      name: item.name,
      rarity: item.rarity,
      rewardXp: achievementXpForRarity(item.rarity),
      icon: item.icon,
    }));
    return {
      achievements,
      revision: createHash('sha256')
        .update(JSON.stringify({ enabled, achievements }))
        .digest('hex'),
    };
  }

  private async eligible(exec: DbExecutor, guildId: string, today: string) {
    const from = new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    return exec
      .select({ session: wordleGlobalSessions })
      .from(wordleCommunityDailyPresence)
      .innerJoin(
        wordleGlobalSessions,
        and(
          eq(
            wordleGlobalSessions.user_id,
            wordleCommunityDailyPresence.user_id,
          ),
          eq(
            wordleGlobalSessions.word_date,
            wordleCommunityDailyPresence.word_date,
          ),
        ),
      )
      .leftJoin(
        wordleCommunityWinAnnouncements,
        and(
          eq(
            wordleCommunityWinAnnouncements.user_id,
            wordleGlobalSessions.user_id,
          ),
          eq(wordleCommunityWinAnnouncements.guild_id, guildId),
          eq(
            wordleCommunityWinAnnouncements.word_date,
            wordleGlobalSessions.word_date,
          ),
        ),
      )
      .where(
        and(
          eq(wordleCommunityDailyPresence.guild_id, guildId),
          gte(wordleGlobalSessions.word_date, from),
          lte(wordleGlobalSessions.word_date, today),
          eq(wordleGlobalSessions.solved, true),
          lte(
            wordleCommunityDailyPresence.first_seen_at,
            wordleGlobalSessions.solved_at,
          ),
          isNull(wordleCommunityWinAnnouncements.user_id),
        ),
      )
      .orderBy(
        asc(wordleGlobalSessions.word_date),
        asc(wordleGlobalSessions.user_id),
      );
  }

  /** Lists only eligible wins and changed attributed awards within the seven-day recovery window. */
  async pendingDeliveries(guildId: string, today: string) {
    const pending: { userId: string; wordDate: string }[] = [];
    for (const { session } of await this.eligible(
      this.database,
      guildId,
      today,
    )) {
      const [delivery] = await this.database
        .select()
        .from(wordleAnnouncementDeliveries)
        .where(this.identity(session.user_id, guildId, session.word_date));
      if (delivery?.terminal || (delivery?.lease_until ?? 0) > this.now())
        continue;
      const { revision } = await this.snapshot(
        this.database,
        session.user_id,
        session.word_date,
        session.id,
      );
      if (delivery?.message_id && delivery.delivered_revision === revision)
        continue;
      pending.push({ userId: session.user_id, wordDate: session.word_date });
      if (pending.length === 100) break;
    }
    return pending;
  }

  /** The first destination is immutable. Expired initial claims require recovery, never a blind resend. */
  async claimDelivery(
    userId: string,
    guildId: string,
    date: string,
    channelId: string,
    today: string,
  ) {
    return this.database.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify([guildId, userId, date])}, 721))`,
      );
      const eligible = (await this.eligible(tx, guildId, today)).find(
        ({ session }) =>
          session.user_id === userId && session.word_date === date,
      );
      if (!eligible) return null;
      const [existing] = await tx
        .select()
        .from(wordleAnnouncementDeliveries)
        .where(this.identity(userId, guildId, date));
      const now = this.now();
      if (existing?.terminal || (existing?.lease_until ?? 0) > now) return null;
      const snapshot = await this.snapshot(
        tx,
        userId,
        date,
        eligible.session.id,
      );
      if (
        existing?.message_id &&
        existing.delivered_revision === snapshot.revision
      )
        return null;
      const nonce =
        existing?.nonce ??
        BigInt(
          `0x${createHash('sha256')
            .update(JSON.stringify([guildId, userId, date]))
            .digest('hex')
            .slice(0, 20)}`,
        ).toString();
      const claimToken = randomUUID();
      const createdAt = existing?.created_at ?? now;
      const recoveryRequired = existing?.recovery_required ?? false;
      await tx
        .insert(wordleAnnouncementDeliveries)
        .values({
          guild_id: guildId,
          user_id: userId,
          word_date: date,
          channel_id: channelId,
          nonce,
          created_at: createdAt,
          claim_token: claimToken,
          claimed_revision: snapshot.revision,
          lease_until: now + 120_000,
          recovery_required: true,
          claim_requires_recovery: recoveryRequired,
        })
        .onConflictDoUpdate({
          target: [
            wordleAnnouncementDeliveries.guild_id,
            wordleAnnouncementDeliveries.user_id,
            wordleAnnouncementDeliveries.word_date,
          ],
          set: {
            claim_token: claimToken,
            claimed_revision: snapshot.revision,
            lease_until: now + 120_000,
            recovery_required: true,
            claim_requires_recovery: recoveryRequired,
          },
        });
      return wordleAnnouncementDeliverySchema.parse({
        userId,
        wordDate: date,
        guesses: JSON.parse(eligible.session.guesses),
        attempts: eligible.session.attempts,
        ...snapshot,
        claimToken,
        nonce,
        createdAt,
        recoveryRequired,
        channelId: existing?.channel_id ?? channelId,
        messageId: existing?.message_id ?? null,
      });
    });
  }

  /** Acks only the lease snapshot; later awards remain pending for an edit. */
  async completeDelivery(input: {
    userId: string;
    guildId: string;
    wordDate: string;
    claimToken: string;
    messageId: string;
    revision: string;
  }) {
    const rows = await this.database
      .update(wordleAnnouncementDeliveries)
      .set({
        message_id: input.messageId,
        delivered_revision: input.revision,
        claim_token: null,
        claimed_revision: null,
        lease_until: 0,
        recovery_required: false,
      })
      .where(
        and(
          this.identity(input.userId, input.guildId, input.wordDate),
          eq(wordleAnnouncementDeliveries.claim_token, input.claimToken),
          eq(wordleAnnouncementDeliveries.claimed_revision, input.revision),
          gt(wordleAnnouncementDeliveries.lease_until, this.now()),
          sql`(${wordleAnnouncementDeliveries.message_id} IS NULL OR ${wordleAnnouncementDeliveries.message_id} = ${input.messageId})`,
        ),
      )
      .returning({ userId: wordleAnnouncementDeliveries.user_id });
    return rows.length > 0;
  }

  /** missing ends delivery permanently; retry is reserved for a proven failure before sending. */
  async releaseDelivery(input: {
    userId: string;
    guildId: string;
    wordDate: string;
    claimToken: string;
    outcome: 'retry' | 'uncertain' | 'missing';
  }) {
    const rows = await this.database
      .update(wordleAnnouncementDeliveries)
      .set({
        claim_token: null,
        claimed_revision: null,
        lease_until: 0,
        recovery_required:
          input.outcome === 'uncertain'
            ? true
            : sql`${wordleAnnouncementDeliveries.claim_requires_recovery}`,
        terminal: input.outcome === 'missing',
      })
      .where(
        and(
          this.identity(input.userId, input.guildId, input.wordDate),
          eq(wordleAnnouncementDeliveries.claim_token, input.claimToken),
          gt(wordleAnnouncementDeliveries.lease_until, this.now()),
        ),
      )
      .returning({ userId: wordleAnnouncementDeliveries.user_id });
    return rows.length > 0;
  }
}
