import type { Db, DbExecutor } from '@marquinhos/database/client';
import {
  gameResults,
  slotsStats,
  userGameResults,
  userLevels,
  userStats,
  xpConfig,
  xpCooldowns,
} from '@marquinhos/database/schema';
import { Inject, Injectable } from '@nestjs/common';
import { DB } from 'database/database.tokens';
import { and, desc, eq, sql } from 'drizzle-orm';
import { AchievementService } from 'modules/gamification/achievement.service';
import { LevelingService } from 'modules/gamification/leveling.service';
import type {
  AddXpResult,
  GameResultInput,
  UserLevel,
  UserStats,
  XpConfig,
} from 'modules/gamification/types';

const DEFAULT_WIN_XP = 20;
const DEFAULT_PARTICIPATE_XP = 5;
const GAME_LEADERBOARD_LIMIT = 25;

const STAT_BY_EVENT: Record<
  string,
  'total_commands' | 'total_scrobbles' | 'total_voice_joins'
> = {
  command: 'total_commands',
  scrobble: 'total_scrobbles',
  voice_join: 'total_voice_joins',
};

const winsSql = sql<number>`sum(CASE WHEN ${userGameResults.position} = 1 THEN 1 ELSE 0 END)::int`;

async function xpAmount(
  exec: DbExecutor,
  eventType: string,
  fallback: number,
): Promise<number> {
  const [row] = await exec
    .select({ xp_amount: xpConfig.xp_amount })
    .from(xpConfig)
    .where(eq(xpConfig.event_type, eventType));
  return row?.xp_amount ?? fallback;
}

@Injectable()
export class GamificationService {
  constructor(
    private readonly levelingService: LevelingService,
    private readonly achievementService: AchievementService,
    @Inject(DB) private readonly database: Db,
  ) {}

  async initializeDefaults(): Promise<void> {
    await this.levelingService.initializeDefaults();
    await this.achievementService.initializeDefaults();
  }

  getXpConfig(): Promise<XpConfig[]> {
    return this.levelingService.getXpConfig();
  }

  getUserLevel(userId: string, guildId: string): Promise<UserLevel> {
    return this.levelingService.getUserLevel(userId, guildId);
  }

  /** Settles one server-calculated wager on an initialized guild profile.
   * The pre-prize balance must cover the stake. Returns null if unavailable.
   */
  async settleWager(
    userId: string,
    guildId: string,
    stake: number,
    prize: number,
  ) {
    return this.applyWager(this.database, userId, guildId, stake, prize);
  }

  /** Atomically updates the wallet and guild Slots records for a server-drawn spin. Unfunded bets return null without changing either. */
  settleSlots(userId: string, guildId: string, stake: number, prize: number) {
    return this.database.transaction(async (tx) => {
      const coins = await this.applyWager(tx, userId, guildId, stake, prize);
      if (coins === null) return null;
      const t = slotsStats;
      const multiplier = prize / stake;
      const wins = Number(prize > 0);
      await tx
        .insert(t)
        .values({
          guild_id: guildId,
          user_id: userId,
          spins: 1,
          wins,
          wagered: stake,
          prizes: prize,
          best: prize,
          multiplier,
        })
        .onConflictDoUpdate({
          target: [t.guild_id, t.user_id],
          set: {
            spins: sql`${t.spins}+1`,
            wins: sql`${t.wins}+${wins}`,
            wagered: sql`${t.wagered}+${stake}`,
            prizes: sql`${t.prizes}+${prize}`,
            best: sql`greatest(${t.best},${prize})`,
            multiplier: sql`greatest(${t.multiplier},${multiplier})`,
          },
        });
      return coins;
    });
  }

  /** Use only verified room identities. Only the caller sees their totals. Guild rankings omit identifiers. */
  async slotsRecords(userId: string, guildId: string) {
    const t = slotsStats;
    const [mine, top] = await Promise.all([
      this.database
        .select()
        .from(t)
        .where(and(eq(t.guild_id, guildId), eq(t.user_id, userId))),
      this.database
        .select({ prize: t.best, mine: sql<boolean>`${t.user_id} = ${userId}` })
        .from(t)
        .where(and(eq(t.guild_id, guildId), sql`${t.best}>0`))
        .orderBy(desc(t.best), t.user_id)
        .limit(5),
    ]);
    const {
      spins = 0,
      wins = 0,
      wagered = 0,
      prizes = 0,
      best = 0,
      multiplier = 0,
    } = mine[0] ?? {};
    return { spins, wins, wagered, prizes, best, multiplier, top };
  }

  private async applyWager(
    db: DbExecutor,
    userId: string,
    guildId: string,
    stake: number,
    prize: number,
  ) {
    if (
      !Number.isSafeInteger(stake) ||
      stake <= 0 ||
      !Number.isSafeInteger(prize) ||
      prize < 0
    )
      throw new RangeError('Invalid wager');
    const [row] = await db
      .update(userLevels)
      .set({ coins: sql`${userLevels.coins} - ${stake} + ${prize}` })
      .where(
        and(
          eq(userLevels.user_id, userId),
          eq(userLevels.guild_id, guildId),
          sql`${userLevels.coins} >= ${stake}`,
        ),
      )
      .returning({ coins: userLevels.coins });
    return row?.coins ?? null;
  }

  async addXP(
    userId: string,
    guildId: string,
    eventType: string,
  ): Promise<AddXpResult> {
    await this.levelingService.ensureUser(userId, guildId);

    const [config] = await this.database
      .select()
      .from(xpConfig)
      .where(eq(xpConfig.event_type, eventType));

    if (!config) throw new Error(`Unknown event type: ${eventType}`);

    if (config.cooldown_ms !== null) {
      const now = Date.now();
      // A row comes back only when this call earned the XP: a fresh insert,
      // or an update the cooldown allowed. Comparing timestamps instead would
      // grant every concurrent call made within the same millisecond.
      const granted = await this.database
        .insert(xpCooldowns)
        .values({
          user_id: userId,
          guild_id: guildId,
          event_type: eventType,
          last_gain: now,
        })
        .onConflictDoUpdate({
          target: [
            xpCooldowns.user_id,
            xpCooldowns.guild_id,
            xpCooldowns.event_type,
          ],
          set: { last_gain: now },
          setWhere: sql`${now}::bigint - ${xpCooldowns.last_gain} >= ${config.cooldown_ms}::bigint`,
        })
        .returning({ lastGain: xpCooldowns.last_gain });

      if (granted.length === 0) {
        return {
          userLevel: await this.levelingService.getUserLevel(userId, guildId),
          onCooldown: true,
          leveledUp: false,
        };
      }
    }

    const statColumn = STAT_BY_EVENT[eventType];
    if (statColumn) {
      await this.database
        .update(userStats)
        .set({ [statColumn]: sql`${userStats[statColumn]} + 1` })
        .where(
          and(eq(userStats.user_id, userId), eq(userStats.guild_id, guildId)),
        );
    }

    await this.levelingService.addXpToUser(userId, guildId, config.xp_amount);

    const initialLeveledUp = await this.levelingService.applyLevelUps(
      userId,
      guildId,
    );
    const bonusLeveledUp = await this.levelingService.applyLevelUps(
      userId,
      guildId,
    );
    const leveledUp = initialLeveledUp || bonusLeveledUp;
    const userLevel = await this.levelingService.getUserLevel(userId, guildId);

    return {
      userLevel,
      onCooldown: false,
      leveledUp,
      newLevel: leveledUp ? userLevel.level : undefined,
    };
  }

  async recordGameResult(input: GameResultInput): Promise<void> {
    await this.database.transaction(async (tx) => {
      const now = Date.now();
      const winXp = await xpAmount(tx, 'game_win', DEFAULT_WIN_XP);
      const participateXp = await xpAmount(
        tx,
        'game_participate',
        DEFAULT_PARTICIPATE_XP,
      );

      const insertedGame = await tx
        .insert(gameResults)
        .values({
          id: input.sessionId,
          guild_id: input.guildId,
          game_type: input.gameType,
          played_at: now,
          duration_ms: input.durationMs ?? null,
        })
        .onConflictDoNothing()
        .returning({ id: gameResults.id });
      if (insertedGame.length === 0) {
        const [existing] = await tx
          .select({
            guild_id: gameResults.guild_id,
            game_type: gameResults.game_type,
          })
          .from(gameResults)
          .where(eq(gameResults.id, input.sessionId));
        if (
          !existing ||
          existing.guild_id !== input.guildId ||
          existing.game_type !== input.gameType
        ) {
          throw new Error('Game result ID collision with different game data');
        }
      }

      for (const player of input.results) {
        await this.levelingService.ensureUser(player.userId, input.guildId, tx);
        const xpAwarded = player.position === 1 ? winXp : participateXp;

        // Only a freshly inserted row awards XP, so a replayed result is a no-op.
        const inserted = await tx
          .insert(userGameResults)
          .values({
            game_result_id: input.sessionId,
            user_id: player.userId,
            position: player.position,
            xp_awarded: xpAwarded,
          })
          .onConflictDoNothing()
          .returning({ userId: userGameResults.user_id });

        if (inserted.length === 0) continue;

        await this.levelingService.addXpToUser(
          player.userId,
          input.guildId,
          xpAwarded,
          tx,
          now,
        );

        await tx
          .update(userStats)
          .set({
            total_games: sql`${userStats.total_games} + 1`,
            games_won: sql`${userStats.games_won} + ${player.position === 1 ? 1 : 0}`,
          })
          .where(
            and(
              eq(userStats.user_id, player.userId),
              eq(userStats.guild_id, input.guildId),
            ),
          );

        await this.levelingService.applyLevelUps(
          player.userId,
          input.guildId,
          tx,
        );
      }
    });
  }

  async getUserGameStats(
    userId: string,
    guildId: string,
  ): Promise<{
    stats: UserStats;
    byGame: { game_type: string; games_played: number; wins: number }[];
  }> {
    await this.levelingService.ensureUser(userId, guildId);

    const [stats] = await this.database
      .select()
      .from(userStats)
      .where(
        and(eq(userStats.user_id, userId), eq(userStats.guild_id, guildId)),
      );

    const gamesPlayed = sql<number>`count(*)::int`;
    const byGame = await this.database
      .select({
        game_type: gameResults.game_type,
        games_played: gamesPlayed,
        wins: winsSql,
      })
      .from(userGameResults)
      .innerJoin(
        gameResults,
        eq(gameResults.id, userGameResults.game_result_id),
      )
      .where(
        and(
          eq(userGameResults.user_id, userId),
          eq(gameResults.guild_id, guildId),
        ),
      )
      .groupBy(gameResults.game_type)
      .orderBy(desc(gamesPlayed));

    return { stats: stats!, byGame };
  }

  async getGameLeaderboard(guildId: string, gameType: string) {
    const totalXpEarned = sql<number>`sum(${userGameResults.xp_awarded})::int`;
    return this.database
      .select({
        user_id: userGameResults.user_id,
        games_played: sql<number>`count(*)::int`,
        wins: winsSql,
        total_xp_earned: totalXpEarned,
      })
      .from(userGameResults)
      .innerJoin(
        gameResults,
        eq(gameResults.id, userGameResults.game_result_id),
      )
      .where(
        and(
          eq(gameResults.guild_id, guildId),
          eq(gameResults.game_type, gameType),
        ),
      )
      .groupBy(userGameResults.user_id)
      .orderBy(desc(winsSql), desc(totalXpEarned))
      .limit(GAME_LEADERBOARD_LIMIT);
  }

  getLeaderboard(guildId: string, limit: number = 10) {
    return this.levelingService.getLeaderboard(guildId, limit);
  }
}
