import type { BlackjackAction } from '@marquinhos/contracts/activity/games/blackjack';
import type { Db } from '@marquinhos/database/client';
import { blackjackTables, userLevels } from '@marquinhos/database/schema';
import { Inject, Injectable } from '@nestjs/common';
import { DB } from 'database/database.tokens';
import { and, eq } from 'drizzle-orm';
import { advance, emptyTable, tableSchema, view } from './table';

@Injectable()
export class BlackjackService {
  constructor(@Inject(DB) private readonly database: Db) {}
  /** Use the verified player and guild only. Serializes all their tables against the same wallet, including Slots. A rejected action returns the latest state. */
  async play(userId: string, guildId: string, action?: BlackjackAction) {
    return this.database.transaction(async (tx) => {
      const key = { user_id: userId, guild_id: guildId };
      const wallet = and(
        eq(userLevels.user_id, userId),
        eq(userLevels.guild_id, guildId),
      );
      await tx.insert(userLevels).values(key).onConflictDoNothing();
      const [row] = await tx
        .select({ coins: userLevels.coins })
        .from(userLevels)
        .where(wallet)
        .for('update');
      const coins = row!.coins;
      const [saved] = await tx
        .select()
        .from(blackjackTables)
        .where(
          and(
            eq(blackjackTables.user_id, userId),
            eq(blackjackTables.guild_id, guildId),
          ),
        );
      const table = saved ? tableSchema.parse(saved.snapshot) : emptyTable();
      if (!action) return { state: view(table, coins), rejected: false };
      const next = advance(table, coins, action);
      if (next === null) return { state: view(table, coins), rejected: true };
      if (next !== coins)
        await tx.update(userLevels).set({ coins: next }).where(wallet);
      await tx
        .insert(blackjackTables)
        .values({ ...key, snapshot: table })
        .onConflictDoUpdate({
          target: [blackjackTables.guild_id, blackjackTables.user_id],
          set: { snapshot: table },
        });
      return { state: view(table, next), rejected: false };
    });
  }
}
