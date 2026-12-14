import * as routes from '@marquinhos/contracts/http/routes/threadSubscriptions';
import type { Db } from '@marquinhos/database/client';
import { threadSubscriptions as t } from '@marquinhos/database/schema';
import { Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { BotAuth } from 'common/decorators/auth.decorators';
import {
  ContractInput,
  type ContractInputValue,
} from 'common/decorators/contract-input.decorator';
import { OnRouteError } from 'common/decorators/on-route-error.decorator';
import { DB } from 'database/database.tokens';
import { and, eq, inArray } from 'drizzle-orm';

@Controller('thread-subscriptions')
export class ThreadSubscriptionsController {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Trusts the authenticated bot to supply the invoking member and authorized channels. */
  @Post()
  @HttpCode(200)
  @BotAuth()
  @OnRouteError({
    event: 'thread_subscriptions.update_failed',
    message: 'Unknown Error',
  })
  async subscriptions(
    @ContractInput(routes.subscriptions)
    input: ContractInputValue<typeof routes.subscriptions>,
  ) {
    const { guildId, userId, change } = input.body;
    const member = and(eq(t.guildId, guildId), eq(t.userId, userId));
    if (change) {
      const { mode, channelIds } = change;
      if (mode === null) {
        await this.db
          .delete(t)
          .where(and(member, inArray(t.channelId, channelIds)));
      } else {
        await this.db
          .insert(t)
          .values(
            [...new Set(channelIds)].map((channelId) => ({
              guildId,
              userId,
              channelId,
              mode,
            })),
          )
          .onConflictDoUpdate({
            target: [t.guildId, t.userId, t.channelId],
            set: { mode },
          });
      }
    }
    return {
      data: await this.db
        .select({ channelId: t.channelId, mode: t.mode })
        .from(t)
        .where(member)
        .orderBy(t.channelId),
    };
  }

  /** Bot-only candidates. Subscriptions do not establish current Discord access. */
  @Get(':guildId/:channelId')
  @BotAuth()
  @OnRouteError({
    event: 'thread_subscriptions.lookup_failed',
    message: 'Unknown Error',
  })
  async subscribers(
    @ContractInput(routes.subscribers)
    input: ContractInputValue<typeof routes.subscribers>,
  ) {
    const { guildId, channelId } = input.params;
    return {
      data: await this.db
        .select({ userId: t.userId, mode: t.mode })
        .from(t)
        .where(and(eq(t.guildId, guildId), eq(t.channelId, channelId))),
    };
  }
}
