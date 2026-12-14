import { index, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

export const threadSubscriptions = pgTable(
  'thread_subscriptions',
  {
    guildId: text('guild_id').notNull(),
    userId: text('user_id').notNull(),
    mode: text('mode', { enum: ['fallback', 'dm', 'mention'] }).notNull(),
    channelId: text('channel_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.guildId, t.userId, t.channelId] }),
    index('thread_subscriptions_channel_idx').on(t.guildId, t.channelId),
  ],
);
