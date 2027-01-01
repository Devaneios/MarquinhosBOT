import { callContract } from '@marquinhos/api-client/bot';
import type { ContractRequest } from '@marquinhos/contracts/http/contract';
import * as admin from '@marquinhos/contracts/http/routes/wordle/admin';
import * as community from '@marquinhos/contracts/http/routes/wordle/community';
import * as deliveries from '@marquinhos/contracts/http/routes/wordle/deliveries';
import * as gameplay from '@marquinhos/contracts/http/routes/wordle/gameplay';
import * as notifications from '@marquinhos/contracts/http/routes/wordle/notifications';
import * as progression from '@marquinhos/contracts/http/routes/wordle/progression';
import type {
  DailyLeaderboardEntry,
  RankedLeaderboardEntry,
  WordleLeaderboardPeriod,
} from '@marquinhos/contracts/http/routes/wordle/schemas';
import * as schemas from '@marquinhos/contracts/http/routes/wordle/schemas';
import * as themes from '@marquinhos/contracts/http/routes/wordle/theme';
import type { WordleTheme } from '@marquinhos/contracts/wordle';
import { logger } from '@marquinhos/utils/logger';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { API_RETRIES, apiClient } from '../marquinhosApiClient';

const AUTOCOMPLETE_TIMEOUT_MS = 2000;

// Write-through cache of each guild's configured announcement channel.
// Private to these accessors: callers never see cache state.
type Channels = { channelId: string | null; nytChannelId?: string };
const wordleConfigCache = new Map<string, Channels>();

/** Records that the user opened or played the daily round in this guild. */
export async function recordWordlePresence(userId: string, guildId: string) {
  return callContract(apiClient(), gameplay.recordPresence, {
    body: { userId, guildId },
  });
}

/**
 * Submits a guess pinned to the daily date fetched immediately before: the
 * request carries a fresh idempotency key and opts into safe HTTP retries,
 * so a lost reply can be replayed without a second guess or XP award.
 */
export async function submitWordleGuess(
  userId: string,
  guildId: string,
  guess: string,
) {
  const {
    data: { wordDate },
  } = await getWordleStats(guildId);
  return callContract(
    apiClient(),
    gameplay.submitGuess,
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

/** Reads the current streak with bot credentials. The API settles past drafts first. */
export async function getCurrentWordleStreak(userId: string, guildId: string) {
  const { data } = await callContract(apiClient(), admin.getStreak, {
    params: { userId, guildId },
  });
  return data.currentStreak;
}

export async function getWordleStats(guildId: string) {
  return callContract(apiClient(), gameplay.getStats, { params: { guildId } });
}

export async function getWordleDayGuesses(guildId: string, date?: string) {
  return callContract(apiClient(), gameplay.getDayGuesses, {
    params: { guildId },
    query: { date },
  });
}

export async function getUserWordleSession(userId: string, guildId: string) {
  return callContract(apiClient(), gameplay.getUserSession, {
    params: { userId, guildId },
  });
}

export async function forceNewWordleWord(guildId: string) {
  return callContract(apiClient(), admin.forceNewWord, {
    body: { guildId },
  });
}

export async function rotateDailyWord(guildId: string) {
  return callContract(apiClient(), admin.rotateDailyWord, {
    body: { guildId },
  });
}

export async function createWordleGoal(
  guildId: string,
  target: number,
  firstDate: string,
  lastDate: string,
) {
  return callContract(apiClient(), community.createGoal, {
    body: { guildId, target, firstDate, lastDate },
  });
}

export async function createWordleBingo(
  guildId: string,
  firstDate: string,
  lastDate: string,
  allowMulti: boolean,
) {
  return callContract(apiClient(), community.createBingo, {
    body: { guildId, firstDate, lastDate, allowMulti },
  });
}

export async function getWordleGallery(guildId: string, week: string) {
  return callContract(apiClient(), community.getBotGallery, {
    params: { guildId },
    query: { week },
  });
}

export async function getWordleNotificationConfig(guildId: string) {
  return callContract(apiClient(), notifications.getNotificationConfig, {
    params: { guildId },
  });
}

export async function setWordleNotificationConfig(
  guildId: string,
  config: { channelId: string | null; collective: boolean; weekly: boolean },
) {
  return callContract(apiClient(), notifications.setNotificationConfig, {
    params: { guildId },
    body: config,
  });
}

export async function claimWordleNotification(guildId: string) {
  return callContract(apiClient(), notifications.claimNotification, {
    params: { guildId },
  });
}

export async function settleWordleNotification(
  guildId: string,
  body: ContractRequest<typeof notifications.settleNotification>['body'],
) {
  return callContract(apiClient(), notifications.settleNotification, {
    params: { guildId },
    body,
  });
}

export async function listUncertainWordleNotifications(guildId: string) {
  return callContract(apiClient(), notifications.listUncertainNotifications, {
    params: { guildId },
  });
}

export async function resolveWordleNotification(
  guildId: string,
  body:
    | { id: string; result: 'found'; messageId: string }
    | { id: string; result: 'confirmed_absent' },
) {
  return callContract(apiClient(), notifications.resolveNotification, {
    params: { guildId },
    body,
  });
}

export async function setWordleConfig(
  guildId: string,
  channelId: string | null,
  nytChannelId: string | null,
  expected: { channelId: string | null; nytChannelId: string | null },
) {
  await callContract(apiClient(), admin.setConfig, {
    body: { guildId, channelId, nytChannelId, expected },
  });
  wordleConfigCache.set(guildId, {
    channelId,
    ...(nytChannelId ? { nytChannelId } : {}),
  });
}

/**
 * Refresh before manual sends or modal display. Modal reads fail fast so the
 * interaction can still be answered. A concurrent save supersedes a pending read.
 */
export async function getWordleConfig(
  guildId: string,
  refresh: boolean | 'modal' = false,
): Promise<{ data: Channels }> {
  const cached = wordleConfigCache.get(guildId);
  if (!refresh && cached) return { data: cached };
  const parsed = await callContract(
    apiClient(),
    admin.getConfig,
    { params: { guildId } },
    // The HTTP client budgets headers and body separately.
    refresh === 'modal' ? { timeout: 1000, retries: 0 } : undefined,
  );
  const current = wordleConfigCache.get(guildId);
  if (current && current !== cached) return { data: current };
  const data = parsed.data ?? { channelId: null };
  wordleConfigCache.set(guildId, data);
  return { data };
}

/** Keep the reservation on timeout. Only a confirmed rejection permits release. */
export async function claimNytWordle(
  guildId: string,
  channelId: string,
  date: string,
  resend: boolean,
) {
  const result = await callContract(apiClient(), admin.claimNytWordle, {
    body: { guildId, channelId, date, resend },
  });
  return result.data;
}

export async function releaseNytWordle(guildId: string, claimId: string) {
  return (
    await callContract(apiClient(), admin.releaseNytWordle, {
      body: { guildId, claimId },
    })
  ).data.released;
}

export async function preloadWordleConfigs(guildIds: string[]): Promise<void> {
  await Promise.all(
    guildIds.map(async (guildId) => {
      try {
        await getWordleConfig(guildId);
      } catch (err) {
        logger.warn(
          `Failed to preload wordle config for guild ${guildId}:`,
          err,
        );
      }
    }),
  );
}

export async function markWordleAnnounced(userId: string, guildId: string) {
  return callContract(apiClient(), admin.markAnnounced, {
    body: { userId, guildId },
  });
}

export async function getWordleAchievements(userId: string, guildId: string) {
  return callContract(apiClient(), progression.getAchievements, {
    params: { guildId, userId },
  });
}

export async function getUnannouncedWordleWins(guildId: string) {
  return callContract(apiClient(), admin.getUnannouncedWins, {
    params: { guildId },
  });
}

/** Lists retryable win sends and same-message achievement updates. */
export async function getWordleAnnouncementDeliveries(guildId: string) {
  return callContract(apiClient(), deliveries.listAnnouncementDeliveries, {
    params: { guildId },
  });
}

/** Claims a fenced snapshot before sending or editing a Discord message. */
export async function claimWordleAnnouncementDelivery(
  body: ContractRequest<typeof deliveries.claimAnnouncementDelivery>['body'],
) {
  return callContract(apiClient(), deliveries.claimAnnouncementDelivery, {
    body,
  });
}

/** Records the exact delivered snapshot and original Discord message. */
export async function completeWordleAnnouncementDelivery(
  body: ContractRequest<typeof deliveries.completeAnnouncementDelivery>['body'],
) {
  return callContract(apiClient(), deliveries.completeAnnouncementDelivery, {
    body,
  });
}

/** Releases failed work without treating an uncertain send as safe to repeat. */
export async function releaseWordleAnnouncementDelivery(
  body: ContractRequest<typeof deliveries.releaseAnnouncementDelivery>['body'],
) {
  return callContract(apiClient(), deliveries.releaseAnnouncementDelivery, {
    body,
  });
}

// Autocomplete has to answer within Discord's 3 seconds, so a slow API gets
// no second try.
export async function validateWordleGuess(guildId: string, guess: string) {
  return callContract(
    apiClient(),
    admin.validateGuess,
    { params: { guildId }, query: { guess } },
    { timeout: AUTOCOMPLETE_TIMEOUT_MS, retries: 0 },
  );
}

export async function getWordlistPoolStats() {
  return callContract(apiClient(), admin.getWordlistPoolStats, {});
}

export async function getWordleLeaderboard(
  guildId: string,
  period: 'daily',
  date?: string,
  offset?: number,
): Promise<{ data: DailyLeaderboardEntry[]; groupStreak: number }>;
export async function getWordleLeaderboard(
  guildId: string,
  period: 'weekly' | 'monthly' | 'all-time',
  date?: undefined,
  offset?: number,
): Promise<{ data: RankedLeaderboardEntry[]; groupStreak: number }>;
export async function getWordleLeaderboard(
  guildId: string,
  period: WordleLeaderboardPeriod,
  date?: string,
  offset?: number,
): Promise<{
  data: DailyLeaderboardEntry[] | RankedLeaderboardEntry[];
  groupStreak: number;
}> {
  const result = await callContract(apiClient(), admin.getLeaderboard, {
    params: { guildId },
    query: {
      period,
      ...(date ? { date } : {}),
      ...(offset === undefined ? {} : { offset }),
    },
  });
  const entries =
    period === 'daily'
      ? z.array(schemas.dailyLeaderboardEntrySchema)
      : z.array(schemas.rankedLeaderboardEntrySchema);
  return {
    data: entries.parse(result.data),
    groupStreak: result.groupStreak,
  };
}

export async function getNextWordlistReviewWord() {
  return callContract(apiClient(), admin.getNextReviewWord, {});
}

export async function submitWordlistReviewDecision(
  word: string,
  decision: 'keep' | 'remove',
) {
  return callContract(apiClient(), admin.submitReviewDecision, {
    body: { word, decision },
  });
}

/** Reads the current guild theme without caching so changes from Activity take effect. */
export async function getWordleTheme(guildId: string) {
  try {
    return (
      await callContract(apiClient(), themes.getBotTheme, {
        params: { guildId },
      })
    ).data.theme;
  } catch (error) {
    logger.warn('Terminhos: theme unavailable, using default', {
      guildId,
      error,
    });
    return 'default' as const;
  }
}

/** Save the guild theme after the bot has verified administrator permissions. */
export async function setWordleTheme(guildId: string, theme: WordleTheme) {
  return (
    await callContract(apiClient(), themes.updateBotTheme, {
      params: { guildId },
      body: { theme },
    })
  ).data.theme;
}
