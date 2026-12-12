import { db } from '@marquinhos/database/client';
import { userLevels, xpConfig } from '@marquinhos/database/schema';
import { afterEach, beforeAll, describe, expect, it, spyOn } from 'bun:test';
import { randomUUID } from 'crypto';
import { and, eq } from 'drizzle-orm';
import { AchievementService } from 'modules/gamification/achievement.service';
import { GamificationService } from 'modules/gamification/index';
import { LevelingService } from 'modules/gamification/leveling.service';

const COMMAND_XP = 5;
const COMMAND_COOLDOWN_MS = 60_000;

function createGamificationService(): GamificationService {
  const leveling = new LevelingService(db);
  return new GamificationService(
    leveling,
    new AchievementService(leveling, db),
    db,
  );
}

let nowSpy: ReturnType<typeof spyOn<DateConstructor, 'now'>> | undefined;
function at(timestamp: number) {
  nowSpy?.mockRestore();
  nowSpy = spyOn(Date, 'now').mockReturnValue(timestamp);
}

beforeAll(async () => {
  await db
    .insert(xpConfig)
    .values({
      event_type: 'command',
      xp_amount: COMMAND_XP,
      cooldown_ms: COMMAND_COOLDOWN_MS,
    })
    .onConflictDoUpdate({
      target: xpConfig.event_type,
      set: { xp_amount: COMMAND_XP, cooldown_ms: COMMAND_COOLDOWN_MS },
    });
});
afterEach(() => {
  nowSpy?.mockRestore();
  nowSpy = undefined;
});

describe('XP cooldown logic', () => {
  const service = createGamificationService();
  const guildId = () => `guild-${randomUUID()}`;

  it('grants XP on the first addXP call', async () => {
    const result = await service.addXP(
      `user-${randomUUID()}`,
      guildId(),
      'command',
    );
    expect(result.onCooldown).toBe(false);
    expect(result.userLevel.total_xp).toBe(COMMAND_XP);
  });

  it('refuses XP when the same call is made within the cooldown window', async () => {
    const guild = guildId();
    const user = `user-${randomUUID()}`;
    const now = 1_800_000_000_000;
    at(now);
    await service.addXP(user, guild, 'command');
    at(now + 1000);
    const second = await service.addXP(user, guild, 'command');
    expect(second.onCooldown).toBe(true);
    expect(second.userLevel.total_xp).toBe(COMMAND_XP);
  });

  it('grants XP again after the cooldown expires', async () => {
    const guild = guildId();
    const user = `user-${randomUUID()}`;
    const now = 1_800_000_000_000;
    at(now);
    await service.addXP(user, guild, 'command');
    at(now + COMMAND_COOLDOWN_MS + 1000);
    const after = await service.addXP(user, guild, 'command');
    expect(after.onCooldown).toBe(false);
    expect(after.userLevel.total_xp).toBe(COMMAND_XP * 2);
  });

  it('does not enforce the cooldown across different users', async () => {
    const guild = guildId();
    const firstUser = `user-${randomUUID()}`;
    const secondUser = `user-${randomUUID()}`;
    const now = 1_800_000_000_000;
    at(now);
    await service.addXP(firstUser, guild, 'command');
    at(now + 1000);
    const result = await service.addXP(secondUser, guild, 'command');
    expect(result.onCooldown).toBe(false);
  });

  it('grants a burst of concurrent calls exactly once, even within one millisecond', async () => {
    const guild = guildId();
    const user = `user-${randomUUID()}`;
    at(1_800_000_000_000);
    const results = await Promise.all(
      Array.from({ length: 5 }, () => service.addXP(user, guild, 'command')),
    );
    expect(results.filter((result) => !result.onCooldown)).toHaveLength(1);
  });
});

describe('recordGameResult', () => {
  const service = createGamificationService();

  it('awards XP once even when the same result is recorded twice at once', async () => {
    const guild = `guild-${randomUUID()}`;
    const input = {
      sessionId: randomUUID(),
      guildId: guild,
      gameType: 'tic-tac-toe',
      results: [
        { userId: 'winner', position: 1 },
        { userId: 'loser', position: 2 },
      ],
    };

    await Promise.allSettled([
      service.recordGameResult(input),
      service.recordGameResult(input),
    ]);

    const stats = await service.getUserGameStats('winner', guild);
    expect(stats.stats.total_games).toBe(1);
    expect(stats.stats.games_won).toBe(1);
  });

  it('rejects a reused result id from another guild before granting participant XP', async () => {
    const sessionId = randomUUID();
    await service.recordGameResult({
      sessionId,
      guildId: `guild-${randomUUID()}`,
      gameType: 'tic-tac-toe',
      results: [{ userId: 'original-player', position: 1 }],
    });

    const otherGuild = `guild-${randomUUID()}`;
    await expect(
      service.recordGameResult({
        sessionId,
        guildId: otherGuild,
        gameType: 'tic-tac-toe',
        results: [{ userId: 'collision-player', position: 1 }],
      }),
    ).rejects.toThrow('Game result ID collision with different game data');

    const stats = await service.getUserGameStats(
      'collision-player',
      otherGuild,
    );
    expect(stats.stats.total_games).toBe(0);
    const [level] = await db
      .select()
      .from(userLevels)
      .where(
        and(
          eq(userLevels.user_id, 'collision-player'),
          eq(userLevels.guild_id, otherGuild),
        ),
      );
    expect(level?.total_xp ?? 0).toBe(0);
  });
});

it('settles concurrent bets against the same guild balance without spending XP', async () => {
  const service = createGamificationService();
  const user = randomUUID();
  const guild = randomUUID();
  expect((await service.getUserLevel(user, guild)).coins).toBe(100);
  const spend = () => service.settleWager(user, guild, 80, 0);
  const results = await Promise.all([spend(), spend()]);
  expect(results).toContain(20);
  expect(results).toContain(null);
  expect(await service.settleWager(user, guild, 25, 1500)).toBeNull();
  expect(await service.settleWager(user, guild, 20, 40)).toBe(40);
  expect(await service.getUserLevel(user, guild)).toMatchObject({
    coins: 40,
    xp: 0,
  });
  expect((await service.getUserLevel(user, randomUUID())).coins).toBe(100);
});

it('keeps Slots records private per guild, ranks one best per player and skips rejected wagers', async () => {
  const service = createGamificationService();
  const guild = randomUUID(),
    user = randomUUID(),
    other = randomUUID(),
    elsewhere = randomUUID();
  for (const [id, room] of [
    [user, guild],
    [other, guild],
    [user, elsewhere],
  ] as const)
    await service.getUserLevel(id, room);
  await service.settleSlots(user, guild, 10, 600);
  await service.settleSlots(user, guild, 20, 40);
  await service.settleSlots(user, guild, 5, 0);
  await service.settleSlots(other, guild, 50, 1500);
  await service.settleSlots(user, elsewhere, 100, 6000);
  expect(await service.settleSlots(other, guild, 50, 0)).toBe(1500);
  expect(await service.slotsRecords(user, guild)).toEqual({
    spins: 3,
    wins: 2,
    wagered: 35,
    prizes: 640,
    best: 600,
    multiplier: 60,
    top: [
      { mine: false, prize: 1500 },
      { mine: true, prize: 600 },
    ],
  });
  const low = randomUUID();
  await service.getUserLevel(low, guild);
  await Promise.all([
    service.settleSlots(low, guild, 100, 0),
    service.settleSlots(low, guild, 100, 0),
  ]);
  expect(await service.settleSlots(low, guild, 5, 300)).toBeNull();
  expect(await service.slotsRecords(low, guild)).toMatchObject({
    spins: 1,
    wagered: 100,
    best: 0,
  });
});
