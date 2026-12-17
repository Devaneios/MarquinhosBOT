import type { Db, DbExecutor } from '@marquinhos/database/client';
import { aiThreadItems, aiThreadSessions } from '@marquinhos/database/schema';
import { Inject, Injectable } from '@nestjs/common';
import { getErrorMessage } from 'common/errors/error-handling';
import { logger } from 'common/logging/logger';
import { DB } from 'database/database.tokens';
import { and, asc, desc, eq, lte, max, sql } from 'drizzle-orm';
import {
  conversationItemSchema,
  type ConversationItem,
} from 'modules/ai-chat/llm/responses.client';

/**
 * Rough chars-per-token ratio. Deliberately conservative: overestimating the
 * transcript size compacts a little early, which is cheap. Underestimating it
 * blows the model's context window mid-thread, which is not.
 */
const CHARS_PER_TOKEN = 3.5;
const DEFAULT_TOKEN_BUDGET = 120_000;
/** Turns kept verbatim when compacting; older ones collapse into a summary. */
const KEEP_RECENT_ITEMS = 20;

export type ThreadMode = 'ask' | 'research';

export interface ThreadSession {
  threadId: string;
  guildId: string;
  channelId: string;
  ownerUserId: string;
  mode: ThreadMode;
  status: 'active' | 'closed';
  turnCount: number;
}

export interface ThreadRegistration {
  threadId: string;
  guildId: string;
  channelId: string;
  ownerUserId: string;
  mode: ThreadMode;
}

/**
 * The transcript of an AI thread, as the raw Responses items the API produced.
 * Storing items verbatim — rather than a flattened "role + text" view — is what
 * lets a later turn replay the model's own reasoning instead of losing it.
 */
@Injectable()
export class ThreadSessionStore {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly tokenBudget: number = DEFAULT_TOKEN_BUDGET,
  ) {}

  /** Registers a thread, or refreshes it if the bot re-registers the same one. */
  async register(registration: ThreadRegistration): Promise<void> {
    const now = Date.now();
    await this.db
      .insert(aiThreadSessions)
      .values({
        thread_id: registration.threadId,
        guild_id: registration.guildId,
        channel_id: registration.channelId,
        owner_user_id: registration.ownerUserId,
        mode: registration.mode,
        status: 'active',
        turn_count: 0,
        created_at: now,
        last_used_at: now,
      })
      .onConflictDoUpdate({
        target: aiThreadSessions.thread_id,
        set: { last_used_at: now, status: 'active' },
      });
  }

  async get(threadId: string): Promise<ThreadSession | null> {
    const [row] = await this.db
      .select()
      .from(aiThreadSessions)
      .where(eq(aiThreadSessions.thread_id, threadId));
    if (!row) return null;
    return {
      threadId: row.thread_id,
      guildId: row.guild_id,
      channelId: row.channel_id,
      ownerUserId: row.owner_user_id,
      mode: row.mode as ThreadMode,
      status: row.status as ThreadSession['status'],
      turnCount: row.turn_count,
    };
  }

  async loadTranscript(threadId: string): Promise<ConversationItem[]> {
    const rows = await this.db
      .select({ seq: aiThreadItems.seq, item_json: aiThreadItems.item_json })
      .from(aiThreadItems)
      .where(eq(aiThreadItems.thread_id, threadId))
      .orderBy(asc(aiThreadItems.seq));

    const items: ConversationItem[] = [];
    for (const row of rows) {
      try {
        items.push(conversationItemSchema.parse(JSON.parse(row.item_json)));
      } catch (error) {
        // A single unreadable row must not take the whole thread down; the
        // model can still work from the turns that survived.
        logger.warn('ai.thread.item_unreadable', {
          threadId,
          seq: row.seq,
          error: getErrorMessage(error),
        });
      }
    }
    return items;
  }

  async append(threadId: string, items: ConversationItem[]): Promise<void> {
    if (items.length === 0) return;
    const now = Date.now();

    await this.db.transaction(async (tx) => {
      // Bumping the session row first takes its lock, which serialises seq
      // allocation between concurrent appends to the same thread.
      await tx
        .update(aiThreadSessions)
        .set({
          turn_count: sql`${aiThreadSessions.turn_count} + 1`,
          last_used_at: now,
        })
        .where(eq(aiThreadSessions.thread_id, threadId));
      let seq = await this.nextSeq(tx, threadId);
      await tx.insert(aiThreadItems).values(
        items.map((item) => ({
          thread_id: threadId,
          seq: seq++,
          item_json: JSON.stringify(item),
          created_at: now,
        })),
      );
    });
  }

  /** Estimated tokens the stored transcript would cost to replay. */
  async estimateTokens(threadId: string): Promise<number> {
    const [row] = await this.db
      .select({
        total: sql<number | null>`sum(length(${aiThreadItems.item_json}))::int`,
      })
      .from(aiThreadItems)
      .where(eq(aiThreadItems.thread_id, threadId));
    return Math.ceil((row?.total ?? 0) / CHARS_PER_TOKEN);
  }

  async needsCompaction(threadId: string): Promise<boolean> {
    return (await this.estimateTokens(threadId)) > this.tokenBudget;
  }

  /**
   * Replaces everything older than the most recent {@link KEEP_RECENT_ITEMS}
   * items with a single summary item. Without this a long-lived thread
   * eventually exceeds the model's context window and every turn starts failing.
   */
  private isUserMessageJson(itemJson: string): boolean {
    try {
      const parsed = JSON.parse(itemJson) as { role?: unknown };
      return parsed.role === 'user';
    } catch {
      return false;
    }
  }

  private async resolveCompactionSplit(
    threadId: string,
    exec: DbExecutor = this.db,
  ): Promise<{
    ascRows: { seq: number; item_json: string }[];
    splitIndex: number;
  } | null> {
    const descRows = await exec
      .select({ seq: aiThreadItems.seq, item_json: aiThreadItems.item_json })
      .from(aiThreadItems)
      .where(eq(aiThreadItems.thread_id, threadId))
      .orderBy(desc(aiThreadItems.seq));
    if (descRows.length <= KEEP_RECENT_ITEMS) return null;

    const ascRows = [...descRows].reverse();
    let splitIndex = ascRows.length - KEEP_RECENT_ITEMS;
    // Keep complete turns anchored on a user message so tool calls/outputs stay paired.
    while (
      splitIndex > 0 &&
      !this.isUserMessageJson(ascRows[splitIndex]!.item_json)
    ) {
      splitIndex--;
    }
    if (splitIndex <= 0) return null;
    return { ascRows, splitIndex };
  }

  async compact(threadId: string, summary: string): Promise<void> {
    const compacted = await this.db.transaction(async (tx) => {
      // Lock the parent session row so concurrent compactions serialize before
      // choosing a cutoff sequence and inserting the replacement summary item.
      await tx
        .select({ thread_id: aiThreadSessions.thread_id })
        .from(aiThreadSessions)
        .where(eq(aiThreadSessions.thread_id, threadId))
        .for('update');

      const plan = await this.resolveCompactionSplit(threadId, tx);
      if (!plan) return null;

      const { ascRows, splitIndex } = plan;
      const cutoffSeq = ascRows[splitIndex - 1]!.seq;
      const summaryItem: ConversationItem = {
        role: 'user',
        content: `<conversa_anterior_resumida>\n${summary}\n</conversa_anterior_resumida>`,
      };

      await tx
        .delete(aiThreadItems)
        .where(
          and(
            eq(aiThreadItems.thread_id, threadId),
            lte(aiThreadItems.seq, cutoffSeq),
          ),
        );
      await tx.insert(aiThreadItems).values({
        thread_id: threadId,
        seq: cutoffSeq,
        item_json: JSON.stringify(summaryItem),
        created_at: Date.now(),
      });

      return {
        removedItems: splitIndex,
        keptItems: ascRows.length - splitIndex,
      };
    });

    if (!compacted) return;

    logger.info('ai.thread.compacted', {
      threadId,
      removedItems: compacted.removedItems,
      keptItems: compacted.keptItems,
    });
  }

  /**
   * Items that would be dropped by the next compaction, so a caller can
   * summarize exactly what it is about to lose.
   */
  async itemsToCompact(threadId: string): Promise<ConversationItem[]> {
    const plan = await this.resolveCompactionSplit(threadId);
    if (!plan) return [];
    const { ascRows, splitIndex } = plan;
    const all = await this.loadTranscript(threadId);
    if (all.length <= ascRows.length - splitIndex) return [];
    return all.slice(0, splitIndex);
  }

  private async nextSeq(exec: DbExecutor, threadId: string): Promise<number> {
    const [row] = await exec
      .select({ maxSeq: max(aiThreadItems.seq) })
      .from(aiThreadItems)
      .where(eq(aiThreadItems.thread_id, threadId));
    return (row?.maxSeq ?? 0) + 1;
  }
}
