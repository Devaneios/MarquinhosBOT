import { z } from 'zod';
import { defineContract, envelope } from '../../contract';
import {
  botSecurity,
  exampleChannel,
  exampleDate,
  exampleGuess,
  exampleGuild,
  examplePlayer,
  exampleStats,
  exampleUserId,
  exampleWord,
  gameplayTags,
  wordleAdminTags,
  wordleBodyTooLarge,
  wordleBotErrors,
  wordleGuildInput,
  wordlePlayerInput,
} from './common';
import {
  dailyLeaderboardEntrySchema,
  forceNewWordResultSchema,
  guildParams,
  messageOnly,
  rankedLeaderboardEntrySchema,
  requiredString,
  unannouncedWordleWinSchema,
  userGuildParams,
  wordleDailyStatsSchema,
  wordleLeaderboardPeriodSchema,
  wordleReviewWordResultSchema,
} from './schemas';

export const rotateDailyWord = defineContract({
  method: 'POST',
  path: '/api/wordle/rotate',
  body: z.object({ guildId: requiredString }),
  response: envelope(forceNewWordResultSchema),
  docs: {
    description:
      'Ensure the global word for the current Wordle calendar date exists. Repeated requests for that date reuse the stored word. The guild ID is accepted for bot compatibility.',
    tags: wordleAdminTags,
    security: botSecurity,
    examples: { body: exampleGuild },
    success: {
      200: {
        description: 'Current daily answer and its date and length.',
        example: { data: exampleWord },
      },
    },
    errors: {
      ...wordleBotErrors,
      400: wordleGuildInput,
      413: wordleBodyTooLarge,
    },
  },
});

export const forceNewWord = defineContract({
  method: 'POST',
  path: '/api/wordle/admin/force-new-word',
  body: z.object({ guildId: requiredString }),
  response: envelope(
    forceNewWordResultSchema.extend({ stats: wordleDailyStatsSchema }),
  ),
  docs: {
    description:
      'In development, replace the current global word and reset the current round. Other environments reject the operation. A replacement affects the shared daily round across guilds.',
    tags: wordleAdminTags,
    security: botSecurity,
    examples: { body: exampleGuild },
    success: {
      200: {
        description:
          'Replacement word and current guild stats after replacement.',
        example: {
          data: {
            ...exampleWord,
            stats: {
              ...exampleStats,
              playersCount: 0,
              winnersCount: 0,
              avgAttempts: 0,
            },
          },
        },
      },
    },
    errors: {
      ...wordleBotErrors,
      400: wordleGuildInput,
      409: {
        description:
          'Global Wordle replacement is unavailable outside development.',
        example: {
          message: 'A palavra global não pode ser trocada antes da virada.',
        },
      },
      413: wordleBodyTooLarge,
    },
  },
});

export const getLeaderboard = defineContract({
  method: 'GET',
  path: '/api/wordle/leaderboard/:guildId',
  params: guildParams,
  query: z.object({
    period: wordleLeaderboardPeriodSchema.catch('all-time'),
    offset: z.coerce.number().int().min(0).max(100000).optional(),
    // Daily only: the word date to rank instead of today, for the final
    // ranking posted just after midnight.
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  }),
  response: z.object({
    data: z.union([
      z.array(dailyLeaderboardEntrySchema),
      z.array(rankedLeaderboardEntrySchema),
    ]),
    groupStreak: z.number(),
  }),
  docs: {
    description:
      'Read ten ranking entries for a guild with an optional offset. Daily rankings can target a specific date and return attempts and solved state. They rank wins first, then fewer attempts, real solves before draft wins, and earlier solve times (unknown times last), with creation time and user ID as stable fallbacks. Longer periods return days played and average score.',
    tags: gameplayTags,
    security: botSecurity,
    examples: {
      params: exampleGuild,
      query: { period: 'daily', date: exampleDate, offset: 0 },
    },
    success: {
      200: {
        description:
          'Ranking entries for the selected period and the guild’s group streak.',
        example: {
          data: [{ userId: exampleUserId, attempts: 3, solved: true }],
          groupStreak: 5,
        },
      },
    },
    errors: { ...wordleBotErrors, 400: wordleGuildInput },
  },
});

export const validateGuess = defineContract({
  method: 'GET',
  path: '/api/wordle/validate/:guildId',
  params: guildParams,
  query: z.object({ guess: requiredString }),
  response: envelope(
    z.object({
      valid: z.boolean(),
      wordLength: z.number(),
      message: z.string(),
    }),
  ),
  docs: {
    description:
      'Check the normalized guess against the current word length and the accepted word bank. This operation does not record a guess.',
    tags: gameplayTags,
    security: botSecurity,
    examples: { params: exampleGuild, query: { guess: exampleGuess.guess } },
    success: {
      200: {
        description:
          'Validity, expected word length, and a message suitable for the Discord interaction.',
        example: {
          data: {
            valid: true,
            wordLength: 5,
            message: '"carta" é uma palavra válida',
          },
        },
      },
    },
    errors: {
      ...wordleBotErrors,
      400: {
        description: 'The guild ID or guess did not pass validation.',
        example: { message: 'guildId e guess são obrigatórios.' },
      },
    },
  },
});

export const setConfig = defineContract({
  method: 'POST',
  path: '/api/wordle/config',
  body: z.object({
    guildId: requiredString,
    channelId: requiredString.nullable(),
    nytChannelId: requiredString.nullable().optional(),
    expected: z
      .object({
        channelId: requiredString.nullable(),
        nytChannelId: requiredString.nullable(),
      })
      .optional(),
  }),
  response: messageOnly,
  docs: {
    description:
      'Save Terminhos and NYT Wordle channels atomically. Null disables a destination. Omit nytChannelId to preserve it. Supply expected destinations to reject stale edits.',
    tags: wordleAdminTags,
    security: botSecurity,
    examples: { body: { ...exampleGuild, ...exampleChannel } },
    success: {
      200: {
        description: 'The channel configuration was saved.',
        example: { message: 'Configuração salva.' },
      },
    },
    errors: {
      ...wordleBotErrors,
      400: {
        description: 'The guild ID or channel selection is invalid.',
        example: { message: 'guildId e channelId são obrigatórios.' },
      },
      409: {
        description: 'Another administrator changed the destinations.',
        example: { message: 'Configuração alterada.' },
      },
      413: wordleBodyTooLarge,
    },
  },
});

export const getConfig = defineContract({
  method: 'GET',
  path: '/api/wordle/config/:guildId',
  params: guildParams,
  response: envelope(
    z
      .object({
        channelId: z.string().nullable(),
        nytChannelId: z.string().optional(),
      })
      .nullable(),
  ),
  docs: {
    description:
      'Read Terminhos and NYT Wordle destinations. Disabled NYT channels are omitted.',
    tags: wordleAdminTags,
    security: botSecurity,
    examples: { params: exampleGuild },
    success: {
      200: {
        description:
          'Current announcement channel or null when no channel is configured.',
        example: { data: exampleChannel },
      },
    },
    errors: { ...wordleBotErrors, 400: wordleGuildInput },
  },
});

export const claimNytWordle = defineContract({
  method: 'POST',
  path: '/api/wordle/nyt/claim',
  body: z.object({
    guildId: requiredString,
    channelId: requiredString,
    date: z.iso.date(),
    resend: z.boolean().optional(),
  }),
  response: envelope(
    z.object({ claimed: z.boolean(), claimId: z.uuid().nullable() }),
  ),
  docs: {
    description:
      'Reserve the previous day’s NYT reveal once per guild, only for the configured channel. Explicit resends of existing reservations have no releasable claim ID.',
    tags: wordleAdminTags,
    security: botSecurity,
    examples: {
      body: { ...exampleGuild, ...exampleChannel, date: exampleDate },
    },
    success: {
      200: {
        description: 'Whether the bot may send this reveal.',
        example: {
          data: {
            claimed: true,
            claimId: '11111111-1111-4111-8111-111111111111',
          },
        },
      },
    },
    errors: {
      ...wordleBotErrors,
      400: {
        description: 'Invalid destination or date.',
        example: { message: 'Destino ou data inválidos.' },
      },
      413: wordleBodyTooLarge,
    },
  },
});

export const releaseNytWordle = defineContract({
  method: 'POST',
  path: '/api/wordle/nyt/release',
  body: z.object({ guildId: requiredString, claimId: z.uuid() }),
  response: envelope(z.object({ released: z.boolean() })),
  docs: {
    description:
      'Release only the matching NYT reservation after a confirmed rejection. Never release on timeout.',
    tags: wordleAdminTags,
    security: botSecurity,
    examples: {
      body: {
        ...exampleGuild,
        claimId: '11111111-1111-4111-8111-111111111111',
      },
    },
    success: {
      200: {
        description: 'Whether this reservation was released.',
        example: { data: { released: true } },
      },
    },
    errors: {
      ...wordleBotErrors,
      400: {
        description: 'Invalid guild or claim ID.',
        example: { message: 'Reserva inválida.' },
      },
      413: wordleBodyTooLarge,
    },
  },
});

export const markAnnounced = defineContract({
  method: 'POST',
  path: '/api/wordle/mark-announced',
  body: z.object({ userId: requiredString, guildId: requiredString }),
  response: envelope(z.object({ claimed: z.boolean() })),
  docs: {
    description:
      'Atomically claim the right to announce a player’s current-day win in a guild. A player is eligible when they were present in the guild before or at the time of the solve.',
    tags: wordleAdminTags,
    security: botSecurity,
    examples: { body: examplePlayer },
    success: {
      200: {
        description:
          'True only when this call created the guild’s announcement claim.',
        example: { data: { claimed: true } },
      },
    },
    errors: {
      ...wordleBotErrors,
      400: wordlePlayerInput,
      413: wordleBodyTooLarge,
    },
  },
});

export const getUnannouncedWins = defineContract({
  method: 'GET',
  path: '/api/wordle/unannounced/:guildId',
  params: guildParams,
  response: envelope(z.array(unannouncedWordleWinSchema)),
  docs: {
    description:
      'List current-day wins eligible for announcement in a guild that have no existing announcement claim. Claim each win before posting to avoid duplicate announcements.',
    tags: wordleAdminTags,
    security: botSecurity,
    examples: { params: exampleGuild },
    success: {
      200: {
        description:
          'Players and scored rows for wins still available to claim.',
        example: {
          data: [
            {
              userId: exampleUserId,
              attempts: 2,
              guesses: [
                exampleGuess,
                {
                  guess: 'crava',
                  feedback: [
                    'correct',
                    'correct',
                    'correct',
                    'correct',
                    'correct',
                  ],
                },
              ],
            },
          ],
        },
      },
    },
    errors: { ...wordleBotErrors, 400: wordleGuildInput },
  },
});

export const getStreak = defineContract({
  method: 'GET',
  path: '/api/wordle/streak/:userId/:guildId',
  params: userGuildParams,
  response: envelope(
    z.object({ currentStreak: z.number(), maxStreak: z.number() }),
  ),
  docs: {
    description:
      'Read the current and longest consecutive victory sequences for the player.',
    tags: gameplayTags,
    security: botSecurity,
    examples: { params: examplePlayer },
    success: {
      200: {
        description: 'Current victory streak and recorded best.',
        example: { data: { currentStreak: 3, maxStreak: 8 } },
      },
    },
    errors: { ...wordleBotErrors, 400: wordlePlayerInput },
  },
});

export const getWordlistPoolStats = defineContract({
  method: 'GET',
  path: '/api/wordle/wordlist-pool-stats',
  response: envelope(
    z.object({ total: z.number(), used: z.number(), remaining: z.number() }),
  ),
  docs: {
    description:
      'Count answer candidates of supported length and previously used words. The reported remaining count is the difference, floored at zero.',
    tags: wordleAdminTags,
    security: botSecurity,

    success: {
      200: {
        description: 'Total candidates, used-word count, and remaining count.',
        example: { data: { total: 3500, used: 320, remaining: 3180 } },
      },
    },
    errors: wordleBotErrors,
  },
});

export const getNextReviewWord = defineContract({
  method: 'GET',
  path: '/api/wordle/review/next',
  response: envelope(wordleReviewWordResultSchema),
  docs: {
    description:
      'Seed the review queue from the answer list when needed, then return the earliest unreviewed word and progress through the queue.',
    tags: wordleAdminTags,
    security: botSecurity,

    success: {
      200: {
        description:
          'Current review word and counts, or a completed state with a null word.',
        example: {
          data: { word: 'crava', index: 413, total: 3500, done: false },
        },
      },
    },
    errors: wordleBotErrors,
  },
});

export const submitReviewDecision = defineContract({
  method: 'POST',
  path: '/api/wordle/review/decision',
  body: z.object({
    word: requiredString,
    decision: z.enum(['keep', 'remove']),
  }),
  response: envelope(wordleReviewWordResultSchema),
  docs: {
    description:
      'Record a keep or remove decision for the normalized candidate, update the active ban list, and return the next pending review item.',
    tags: wordleAdminTags,
    security: botSecurity,
    examples: { body: { word: 'crava', decision: 'keep' } },
    success: {
      200: {
        description: 'Review queue after recording the decision.',
        example: {
          data: { word: 'creme', index: 414, total: 3500, done: false },
        },
      },
    },
    errors: {
      ...wordleBotErrors,
      400: {
        description:
          'The request requires a word and a keep or remove decision.',
        example: {
          message: 'word e decision ("keep" ou "remove") são obrigatórios.',
        },
      },
      413: wordleBodyTooLarge,
    },
  },
});
