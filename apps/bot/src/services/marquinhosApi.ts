import {
  callContract,
  HttpClient,
  HttpError,
} from '@marquinhos/api-client/bot';
import { env } from '@marquinhos/config/environment';
import type { GameId } from '@marquinhos/contracts/activity/gameId';
import type { ContractRequest } from '@marquinhos/contracts/http/contract';
import * as activity from '@marquinhos/contracts/http/routes/activity';
import * as aiChat from '@marquinhos/contracts/http/routes/aiChat';
import * as emojiReaction from '@marquinhos/contracts/http/routes/emojiReaction';
import * as gamification from '@marquinhos/contracts/http/routes/gamification';
import { health } from '@marquinhos/contracts/http/routes/health';
import * as threads from '@marquinhos/contracts/http/routes/threadSubscriptions';
import * as wordleAdmin from '@marquinhos/contracts/http/routes/wordle/admin';
import * as wordleCommunity from '@marquinhos/contracts/http/routes/wordle/community';
import * as wordleDeliveries from '@marquinhos/contracts/http/routes/wordle/deliveries';
import * as wordleGameplay from '@marquinhos/contracts/http/routes/wordle/gameplay';
import * as wordleNotifications from '@marquinhos/contracts/http/routes/wordle/notifications';
import * as wordleProgression from '@marquinhos/contracts/http/routes/wordle/progression';
import type {
  DailyLeaderboardEntry,
  RankedLeaderboardEntry,
  WordleLeaderboardPeriod,
} from '@marquinhos/contracts/http/routes/wordle/schemas';
import * as wordleSchemas from '@marquinhos/contracts/http/routes/wordle/schemas';
import type { WordleDraftWrite } from '@marquinhos/contracts/wordle';

import { reportError } from '@marquinhos/utils/errorHandling';
import { logger } from '@marquinhos/utils/logger';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';

const wordle = {
  ...wordleSchemas,
  ...wordleProgression,
  ...wordleCommunity,
  ...wordleNotifications,
  ...wordleGameplay,
  ...wordleAdmin,
  ...wordleDeliveries,
};

function extractErrorMessage(data: unknown, fallback: string): unknown {
  if (
    data &&
    typeof data === 'object' &&
    'message' in data &&
    typeof data.message === 'string'
  ) {
    return data.message;
  }
  return data ?? fallback;
}

// Statuses the API answers for ordinary refusals (an invalid or repeated
// guess, something not found): the caller shows them to the user, and
// reporting them would flood the admin's error DMs and history.
const EXPECTED_REFUSAL_STATUSES: ReadonlySet<number> = new Set([
  400, 404, 409, 422,
]);

export function handleApiResponseError(error: unknown): never {
  if (error instanceof HttpError) {
    const errorMsg = extractErrorMessage(error.response?.data, error.message);
    const status = error.response?.status;
    if (status !== undefined && EXPECTED_REFUSAL_STATUSES.has(status)) {
      logger.info(`API refused ${error.config?.url} (${status}): ${errorMsg}`);
      throw error;
    }
    logger.error(`API Error on ${error.config?.url}: ${errorMsg}`);
    reportError(error, {
      origin: `API:${error.config?.url ?? 'unknown'}`,
      logLevel: 'warn',
    });
    throw error;
  }
  logger.error(`API Error: ${String(error)}`);
  reportError(error, { origin: 'API:unknown', logLevel: 'warn' });
  throw error;
}

const API_RETRIES = 3;
const AUTOCOMPLETE_TIMEOUT_MS = 2000;

export class MarquinhosApiService {
  private static instance: MarquinhosApiService;
  private client: HttpClient;
  private wordleConfigCache = new Map<string, string | null>();
  private wordleDraftRevisions = new Map<
    string,
    { date: string; revision: number }
  >();

  private constructor() {
    this.client = new HttpClient({
      baseURL: env.MARQUINHOS_API_URL,
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: 15000,
      retries: API_RETRIES,
      onRetry: (message) => logger.warn(message),
    });

    this.client.interceptors.request.use((config) => {
      config.headers = {
        ...config.headers,
        Authorization: `Bearer ${env.MARQUINHOS_API_KEY}`,
      };
      return config;
    });

    this.client.interceptors.response.use(
      (response) => response,
      handleApiResponseError,
    );
  }

  public static getInstance(): MarquinhosApiService {
    if (!MarquinhosApiService.instance) {
      MarquinhosApiService.instance = new MarquinhosApiService();
    }
    return MarquinhosApiService.instance;
  }

  // Gamification API calls
  async addXP(userId: string, guildId: string, eventType: string) {
    return callContract(this.client, gamification.addXp, {
      body: { userId, guildId, eventType },
    });
  }

  async postGameResult(
    body: ContractRequest<typeof gamification.recordGameResult>['body'],
  ) {
    return callContract(this.client, gamification.recordGameResult, { body });
  }

  async respondToTag(body: ContractRequest<typeof aiChat.respond>['body']) {
    const startedAt = Date.now();
    const data = await callContract(
      this.client,
      aiChat.respond,
      { body },
      { timeout: 120000 },
    );
    logger.info(
      `[ai-chat] respondToTag user=${body.userId} status=${data.data.status} category=${data.data.category ?? '-'} trace=${data.data.traceId ?? '-'} ${Date.now() - startedAt}ms`,
    );
    return data;
  }

  async askInThread(body: ContractRequest<typeof aiChat.askInThread>['body']) {
    const startedAt = Date.now();
    const data = await callContract(
      this.client,
      aiChat.askInThread,
      { body },
      { timeout: 120000 },
    );
    logger.info(
      `[ai-chat] askInThread thread=${body.threadId} status=${data.data.status} trace=${data.data.traceId ?? '-'} ${Date.now() - startedAt}ms`,
    );
    return data;
  }

  async startResearch(
    body: ContractRequest<typeof aiChat.startResearch>['body'],
  ) {
    // Safe to repeat: the API dedupes on the body's idempotencyKey.
    const data = await callContract(
      this.client,
      aiChat.startResearch,
      { body },
      { retries: API_RETRIES },
    );
    logger.info(
      `[ai-chat] startResearch thread=${body.threadId} status=${data.data.status} job=${data.data.status === 'accepted' ? data.data.jobId : '-'}`,
    );
    return data;
  }

  async getResearchJob(jobId: string) {
    return callContract(this.client, aiChat.getResearchJob, {
      params: { jobId },
    });
  }

  /** Lists or updates only the invoking member’s channel preferences. Throws on API failure. */
  async threadSubscriptions(
    body: ContractRequest<typeof threads.subscriptions>['body'],
  ) {
    return (await callContract(this.client, threads.subscriptions, { body }))
      .data;
  }

  /** Candidates only. Check visibility on Discord before sending. Throws on API failure. */
  async threadSubscribers(guildId: string, channelId: string) {
    return (
      await callContract(this.client, threads.subscribers, {
        params: { guildId, channelId },
      })
    ).data;
  }

  async chooseEmojiReactions(
    body: ContractRequest<typeof emojiReaction.choose>['body'],
  ) {
    return callContract(this.client, emojiReaction.choose, { body });
  }

  async getUserGameStats(userId: string, guildId: string) {
    return callContract(this.client, gamification.getUserGameStats, {
      params: { userId, guildId },
    });
  }

  async getGameLeaderboard(guildId: string, gameType: string) {
    return callContract(this.client, gamification.getGameLeaderboard, {
      params: { guildId, gameType },
    });
  }

  async getUserLevel(userId: string, guildId: string) {
    return callContract(this.client, gamification.getUserLevel, {
      params: { userId, guildId },
    });
  }

  async getLeaderboard(guildId: string, limit: number = 10) {
    return callContract(this.client, gamification.getLeaderboard, {
      params: { guildId },
      query: { limit },
    });
  }

  /** Reads anonymous counts for channels in a single guild using the bot credential. */
  async getVoicePresence(guildId: string, channelIds: string[]) {
    return callContract(this.client, activity.voicePresence, {
      body: { guildId, channelIds },
    });
  }

  async recordActivityDeepLink(userId: string, guildId: string, game: GameId) {
    return callContract(this.client, activity.recordDeepLink, {
      body: { userId, guildId, game },
    });
  }

  async healthCheck(): Promise<boolean> {
    try {
      await callContract(this.client, health, {});
      return true;
    } catch {
      return false;
    }
  }

  // Wordle/Termo API calls
  async recordWordlePresence(userId: string, guildId: string) {
    return callContract(this.client, wordle.recordPresence, {
      body: { userId, guildId },
    });
  }

  async submitWordleGuess(userId: string, guildId: string, guess: string) {
    const {
      data: { wordDate },
    } = await this.getWordleStats(guildId);
    return callContract(
      this.client,
      wordle.submitGuess,
      {
        body: {
          userId,
          guildId,
          guess,
          requestId: randomUUID(),
          date: wordDate,
        },
      },
      { retries: API_RETRIES },
    );
  }

  async writeWordleDraft(
    userId: string,
    guildId: string,
    draft: Omit<WordleDraftWrite, 'expectedRevision'>,
    isCurrent: () => boolean = () => true,
  ) {
    // One entry per player and community: a new day replaces the old one, so
    // the map does not grow with every date played.
    const key = `${userId}:${guildId}`;
    const known = this.wordleDraftRevisions.get(key);
    const remember = (revision: number) =>
      this.wordleDraftRevisions.set(key, { date: draft.date, revision });
    let expectedRevision = known?.date === draft.date ? known.revision : 0;
    let result = await callContract(this.client, wordle.writeDraft, {
      body: { userId, guildId, ...draft, expectedRevision },
    });
    if (result.data.status === 'saved') {
      if (isCurrent()) remember(result.data.draft.revision);
    } else if (result.data.status === 'conflict') {
      if (!isCurrent()) return result;
      expectedRevision = result.data.draft?.revision ?? 0;
      remember(expectedRevision);
      if (result.data.draft) {
        if (!isCurrent()) return result;
        result = await callContract(this.client, wordle.writeDraft, {
          body: { userId, guildId, ...draft, expectedRevision },
        });
        if (result.data.status === 'saved' && isCurrent())
          remember(result.data.draft.revision);
      }
    } else if (isCurrent()) {
      this.wordleDraftRevisions.delete(key);
    }
    return result;
  }

  async getWordleStats(guildId: string) {
    return callContract(this.client, wordle.getStats, { params: { guildId } });
  }

  async getWordleDayGuesses(guildId: string, date?: string) {
    return callContract(this.client, wordle.getDayGuesses, {
      params: { guildId },
      query: { date },
    });
  }

  async getUserWordleSession(userId: string, guildId: string) {
    return callContract(this.client, wordle.getUserSession, {
      params: { userId, guildId },
    });
  }

  async forceNewWordleWord(guildId: string) {
    return callContract(this.client, wordle.forceNewWord, {
      body: { guildId },
    });
  }

  async rotateDailyWord(guildId: string) {
    return callContract(this.client, wordle.rotateDailyWord, {
      body: { guildId },
    });
  }

  async createWordleGoal(
    guildId: string,
    target: number,
    firstDate: string,
    lastDate: string,
  ) {
    return callContract(this.client, wordle.createGoal, {
      body: { guildId, target, firstDate, lastDate },
    });
  }

  async createWordleBingo(
    guildId: string,
    firstDate: string,
    lastDate: string,
    allowMulti: boolean,
  ) {
    return callContract(this.client, wordle.createBingo, {
      body: { guildId, firstDate, lastDate, allowMulti },
    });
  }

  async getWordleGallery(guildId: string, week: string) {
    return callContract(this.client, wordle.getBotGallery, {
      params: { guildId },
      query: { week },
    });
  }

  async getWordleNotificationConfig(guildId: string) {
    return callContract(this.client, wordle.getNotificationConfig, {
      params: { guildId },
    });
  }
  async setWordleNotificationConfig(
    guildId: string,
    config: { channelId: string | null; collective: boolean; weekly: boolean },
  ) {
    return callContract(this.client, wordle.setNotificationConfig, {
      params: { guildId },
      body: config,
    });
  }
  async claimWordleNotification(guildId: string) {
    return callContract(this.client, wordle.claimNotification, {
      params: { guildId },
    });
  }
  async settleWordleNotification(
    guildId: string,
    body: ContractRequest<typeof wordle.settleNotification>['body'],
  ) {
    return callContract(this.client, wordle.settleNotification, {
      params: { guildId },
      body,
    });
  }

  async listUncertainWordleNotifications(guildId: string) {
    return callContract(this.client, wordle.listUncertainNotifications, {
      params: { guildId },
    });
  }
  async resolveWordleNotification(
    guildId: string,
    body:
      | { id: string; result: 'found'; messageId: string }
      | { id: string; result: 'confirmed_absent' },
  ) {
    return callContract(this.client, wordle.resolveNotification, {
      params: { guildId },
      body,
    });
  }

  async setWordleConfig(guildId: string, channelId: string) {
    const data = await callContract(this.client, wordle.setConfig, {
      body: { guildId, channelId },
    });
    this.wordleConfigCache.set(guildId, channelId);
    return data;
  }

  async getWordleConfig(
    guildId: string,
  ): Promise<{ data: { channelId: string | null } }> {
    if (this.wordleConfigCache.has(guildId)) {
      return {
        data: { channelId: this.wordleConfigCache.get(guildId) ?? null },
      };
    }
    const parsed = await callContract(this.client, wordle.getConfig, {
      params: { guildId },
    });
    const channelId = parsed.data?.channelId ?? null;
    this.wordleConfigCache.set(guildId, channelId);
    return { data: { channelId } };
  }

  async preloadWordleConfigs(guildIds: string[]): Promise<void> {
    await Promise.all(
      guildIds.map(async (guildId) => {
        try {
          await this.getWordleConfig(guildId);
        } catch (err) {
          logger.warn(
            `Failed to preload wordle config for guild ${guildId}:`,
            err,
          );
        }
      }),
    );
  }

  async markWordleAnnounced(userId: string, guildId: string) {
    return callContract(this.client, wordle.markAnnounced, {
      body: { userId, guildId },
    });
  }

  async getWordleAchievements(userId: string, guildId: string) {
    return callContract(this.client, wordle.getAchievements, {
      params: { guildId, userId },
    });
  }

  async getUnannouncedWordleWins(guildId: string) {
    return callContract(this.client, wordle.getUnannouncedWins, {
      params: { guildId },
    });
  }

  /** Lists retryable win sends and same-message achievement updates. */
  async getWordleAnnouncementDeliveries(guildId: string) {
    return callContract(this.client, wordle.listAnnouncementDeliveries, {
      params: { guildId },
    });
  }

  /** Claims a fenced snapshot before sending or editing a Discord message. */
  async claimWordleAnnouncementDelivery(
    body: ContractRequest<typeof wordle.claimAnnouncementDelivery>['body'],
  ) {
    return callContract(this.client, wordle.claimAnnouncementDelivery, {
      body,
    });
  }

  /** Records the exact delivered snapshot and original Discord message. */
  async completeWordleAnnouncementDelivery(
    body: ContractRequest<typeof wordle.completeAnnouncementDelivery>['body'],
  ) {
    return callContract(this.client, wordle.completeAnnouncementDelivery, {
      body,
    });
  }

  /** Releases failed work without treating an uncertain send as safe to repeat. */
  async releaseWordleAnnouncementDelivery(
    body: ContractRequest<typeof wordle.releaseAnnouncementDelivery>['body'],
  ) {
    return callContract(this.client, wordle.releaseAnnouncementDelivery, {
      body,
    });
  }

  // Only autocomplete uses this, and it must answer within Discord's 3
  // seconds, so a slow API gets no second try.
  async validateWordleGuess(guildId: string, guess: string) {
    return callContract(
      this.client,
      wordle.validateGuess,
      { params: { guildId }, query: { guess } },
      { timeout: AUTOCOMPLETE_TIMEOUT_MS, retries: 0 },
    );
  }

  async getWordlistPoolStats() {
    return callContract(this.client, wordle.getWordlistPoolStats, {});
  }

  async getWordleLeaderboard(
    guildId: string,
    period: 'daily',
    date?: string,
    offset?: number,
  ): Promise<{ data: DailyLeaderboardEntry[]; groupStreak: number }>;
  async getWordleLeaderboard(
    guildId: string,
    period: 'weekly' | 'monthly' | 'all-time',
    date?: undefined,
    offset?: number,
  ): Promise<{ data: RankedLeaderboardEntry[]; groupStreak: number }>;
  async getWordleLeaderboard(
    guildId: string,
    period: WordleLeaderboardPeriod,
    date?: string,
    offset?: number,
  ): Promise<{
    data: DailyLeaderboardEntry[] | RankedLeaderboardEntry[];
    groupStreak: number;
  }> {
    const result = await callContract(this.client, wordle.getLeaderboard, {
      params: { guildId },
      query: {
        period,
        ...(date ? { date } : {}),
        ...(offset === undefined ? {} : { offset }),
      },
    });
    const entries =
      period === 'daily'
        ? z.array(wordle.dailyLeaderboardEntrySchema)
        : z.array(wordle.rankedLeaderboardEntrySchema);
    return {
      data: entries.parse(result.data),
      groupStreak: result.groupStreak,
    };
  }

  async getNextWordlistReviewWord() {
    return callContract(this.client, wordle.getNextReviewWord, {});
  }

  async submitWordlistReviewDecision(
    word: string,
    decision: 'keep' | 'remove',
  ) {
    return callContract(this.client, wordle.submitReviewDecision, {
      body: { word, decision },
    });
  }
}
