import { z } from 'zod';
import {
  wordleDraftWriteResultSchema,
  wordleDraftWriteSchema,
} from '../../../wordle';
import { defineContract, envelope } from '../../contract';
import {
  botSecurity,
  exampleDate,
  exampleDraft,
  exampleGuess,
  exampleGuild,
  exampleGuildId,
  examplePlayer,
  exampleRequestId,
  exampleStats,
  exampleUserId,
  gameplayTags,
  wordleBodyTooLarge,
  wordleBotErrors,
  wordleGuildInput,
  wordlePlayerInput,
} from './common';
import {
  guildParams,
  requiredString,
  userGuildParams,
  wordleDailyStatsSchema,
  wordleDayGuessesSchema,
  wordleGuessResultSchema,
  wordleSessionSchema,
} from './schemas';

export const submitGuess = defineContract({
  method: 'POST',
  path: '/api/wordle/guess',
  body: z.object({
    userId: requiredString,
    guildId: requiredString,
    guess: requiredString,
    requestId: z.uuid().optional(),
    date: z.iso.date().optional(),
  }),
  response: envelope(wordleGuessResultSchema),
  docs: {
    description:
      'Submit a guess to the player’s shared daily round. Send the same request ID when retrying an accepted action so the API can replay its receipt. The optional date identifies the intended daily round.',
    tags: gameplayTags,
    security: botSecurity,
    examples: {
      body: {
        ...examplePlayer,
        guess: exampleGuess.guess,
        requestId: exampleRequestId,
        date: exampleDate,
      },
    },
    success: {
      200: {
        description:
          'Accepted guess, letter feedback, and updated round state.',
        example: {
          data: {
            ...exampleGuess,
            guesses: [exampleGuess],
            solved: false,
            attempts: 1,
            wordLength: 5,
            requestId: exampleRequestId,
          },
        },
      },
    },
    errors: {
      ...wordleBotErrors,
      400: {
        description:
          'The input, guess, or selected round did not meet the gameplay rules.',
        example: {
          message: 'Palavra não encontrada na lista de palavras válidas.',
        },
      },
      413: wordleBodyTooLarge,
    },
  },
});

export const recordPresence = defineContract({
  method: 'POST',
  path: '/api/wordle/presence',
  body: z.object({ userId: requiredString, guildId: requiredString }),
  response: envelope(z.object({ recorded: z.literal(true) })),
  docs: {
    description:
      'Record that the user opened or played the daily round in this guild. The bot can call this before any guess is accepted.',
    tags: gameplayTags,
    security: botSecurity,
    examples: { body: examplePlayer },
    success: {
      200: {
        description:
          'Daily participation was recorded for the supplied user and guild.',
        example: { data: { recorded: true } },
      },
    },
    errors: {
      ...wordleBotErrors,
      400: wordlePlayerInput,
      413: wordleBodyTooLarge,
    },
  },
});

export const writeDraft = defineContract({
  method: 'POST',
  path: '/api/wordle/draft',
  body: z
    .object({
      userId: requiredString,
      guildId: requiredString,
    })
    .merge(wordleDraftWriteSchema),
  response: envelope(wordleDraftWriteResultSchema),
  docs: {
    description:
      'Save the unfinished row for a dated round using its expected revision. Read the draft in a conflict response before sending a new write. A closed response means the round can no longer accept drafts.',
    tags: gameplayTags,
    security: botSecurity,
    examples: {
      body: { ...examplePlayer, ...exampleDraft, expectedRevision: 0 },
    },
    success: {
      200: {
        description:
          'Draft saved, a revision conflict detected, or draft writes closed for this round.',
        example: {
          data: { status: 'saved', draft: { ...exampleDraft, revision: 1 } },
        },
      },
    },
    errors: {
      ...wordleBotErrors,
      400: {
        description:
          'The draft position, cell count, date, revision, or player identifiers failed validation.',
        example: { message: 'Rascunho inválido.' },
      },
      413: wordleBodyTooLarge,
    },
  },
});

export const getStats = defineContract({
  method: 'GET',
  path: '/api/wordle/stats/:guildId',
  params: guildParams,
  response: envelope(wordleDailyStatsSchema),
  docs: {
    description:
      'Read counts and average winning attempts for the current daily round in the supplied guild. The date follows the configured Wordle calendar.',
    tags: gameplayTags,
    security: botSecurity,
    examples: { params: exampleGuild },
    success: {
      200: {
        description: 'Current round date, length, and participation summary.',
        example: { data: exampleStats },
      },
    },
    errors: { ...wordleBotErrors, 400: wordleGuildInput },
  },
});

export const getUserSession = defineContract({
  method: 'GET',
  path: '/api/wordle/session/:userId/:guildId',
  params: userGuildParams,
  response: envelope(wordleSessionSchema.nullable()),
  docs: {
    description:
      'Restore the player’s accepted rows for the current global daily Wordle round using the supplied guild context.',
    tags: gameplayTags,
    security: botSecurity,
    examples: { params: examplePlayer },
    success: {
      200: {
        description:
          'Current session or null when the player has no saved session.',
        example: {
          data: {
            id: 'a2f6d7af-93d8-4c31-9046-c224e4cef6c4',
            user_id: exampleUserId,
            guild_id: exampleGuildId,
            word_date: exampleDate,
            guesses: [exampleGuess],
            solved: false,
            solved_from_draft: false,
            attempts: 1,
            created_at: 1795629600000,
          },
        },
      },
    },
    errors: { ...wordleBotErrors, 400: wordlePlayerInput },
  },
});

export const getDayGuesses = defineContract({
  method: 'GET',
  path: '/api/wordle/day-guesses/:guildId',
  params: guildParams,
  query: z.object({ date: z.iso.date().optional() }),
  response: envelope(wordleDayGuessesSchema.nullable()),
  docs: {
    description:
      'Read the answer and accepted rows used by the bot to build a guild summary for the requested day. Omitting the date reads the current round.',
    tags: gameplayTags,
    security: botSecurity,
    examples: { params: exampleGuild, query: { date: exampleDate } },
    success: {
      200: {
        description:
          'Day answer and collected guess rows, or null if the day has no word.',
        example: {
          data: {
            word: 'crava',
            wordDate: exampleDate,
            wordLength: 5,
            guesses: [exampleGuess],
          },
        },
      },
    },
    errors: { ...wordleBotErrors, 400: wordleGuildInput },
  },
});
