import { z } from 'zod';
import {
  guessRowSchema,
  letterFeedbackSchema,
  wordleAchievementUpdateSchema,
} from '../../../wordle';

export const requiredString = z.string().min(1);

export const guildParams = z.object({ guildId: requiredString });

export const userGuildParams = z.object({
  userId: requiredString,
  guildId: requiredString,
});

export const wordleGuessResultSchema = z.object({
  guess: z.string(),
  feedback: z.array(letterFeedbackSchema),
  guesses: z.array(guessRowSchema),
  solved: z.boolean(),
  attempts: z.number(),
  wordLength: z.number(),
  streak: z.number().optional(),
  achievementBaseline: z.array(z.string()).optional(),
  requestId: z.uuid().optional(),
  achievementUpdate: wordleAchievementUpdateSchema.optional(),
});

export type WordleGuessResult = z.output<typeof wordleGuessResultSchema>;

export const wordleDailyStatsSchema = z.object({
  wordDate: z.string(),
  wordLength: z.number(),
  playersCount: z.number(),
  winnersCount: z.number(),
  avgAttempts: z.number(),
});

export type WordleDailyStats = z.output<typeof wordleDailyStatsSchema>;

export const wordleDayGuessesSchema = z.object({
  word: z.string(),
  wordDate: z.string(),
  wordLength: z.number(),
  guesses: z.array(guessRowSchema),
});

export type WordleDayGuesses = z.output<typeof wordleDayGuessesSchema>;

export const wordleSessionSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  guild_id: z.string(),
  word_date: z.string(),
  guesses: z.array(guessRowSchema),
  solved: z.boolean(),
  solved_from_draft: z.boolean(),
  attempts: z.number(),
  created_at: z.number(),
});

export const forceNewWordResultSchema = z.object({
  word: z.string(),
  wordDate: z.string(),
  wordLength: z.number(),
});

export const unannouncedWordleWinSchema = z.object({
  userId: z.string(),
  guesses: z.array(guessRowSchema),
  attempts: z.number(),
});

export type UnannouncedWordleWin = z.output<typeof unannouncedWordleWinSchema>;

export const wordleReviewWordResultSchema = z.object({
  word: z.string().nullable(),
  index: z.number(),
  total: z.number(),
  done: z.boolean(),
});

export const dailyLeaderboardEntrySchema = z.object({
  userId: z.string(),
  attempts: z.number(),
  solved: z.boolean(),
  showcase: z.array(z.string()).max(3).optional(),
});

export type DailyLeaderboardEntry = z.output<
  typeof dailyLeaderboardEntrySchema
>;

export const rankedLeaderboardEntrySchema = z.object({
  userId: z.string(),
  totalDays: z.number(),
  avgScore: z.number(),
  showcase: z.array(z.string()).max(3).optional(),
});

export type RankedLeaderboardEntry = z.output<
  typeof rankedLeaderboardEntrySchema
>;

export const wordleLeaderboardPeriodSchema = z.enum([
  'daily',
  'weekly',
  'monthly',
  'all-time',
]);

export type WordleLeaderboardPeriod = z.output<
  typeof wordleLeaderboardPeriodSchema
>;

export const messageOnly = z.object({ message: z.string() });
