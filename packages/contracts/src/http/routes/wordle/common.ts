import { z } from 'zod';
import {
  wordleGoalBadgeSchema,
  wordlePatternEvidenceSchema,
} from '../../../wordle';
import { requiredString } from './schemas';

export const playerTags = ['Wordle player profile'] as const;

export const activitySecurity = ['discordActivityBearer'] as const;

export const configExample = {
  invertActionKeys: false,
  enableSounds: false,
  enableSpaceKey: true,
  enableArrowKeys: true,
};

export const showcaseExample = ['wordle_v2_wins_1'];

export const rewardsExample = {
  owned: [],
  title: null,
  frame: null,
  badges: [],
};

export const playerReadErrors = {
  401: {
    description:
      'The Activity bearer token is missing or no longer resolves to a Discord user.',
    example: { message: 'Unauthorized' },
  },
  429: {
    description: 'The caller exceeded the API request limit.',
    example: { message: 'ThrottlerException: Too Many Requests' },
  },
  500: {
    description: 'Discord identity verification or persistence failed.',
    example: { message: 'Internal Server Error' },
  },
};

export const playerBodyTooLarge = {
  description: 'The JSON request exceeded the API body size limit.',
  example: { message: 'Request body too large' },
};

export const rewardsStateSchema = z.object({
  owned: z.array(z.string()),
  title: z.string().nullable(),
  frame: z.string().nullable(),
  badges: z.array(wordleGoalBadgeSchema),
});

export const botSecurity = ['botBearer'] as const;

export const exampleGuildId = '123456789012345678';

export const exampleGuild = { guildId: exampleGuildId };

export const exampleUserId = '234567890123456789';

export const communityTags = ['Wordle communities'] as const;

export const communityMemberErrors = {
  ...playerReadErrors,
  400: {
    description: 'The guild or operation input failed validation.',
    example: { message: 'Invalid request' },
  },
  403: {
    description: 'The Discord user is outside the requested community.',
    example: { message: 'Not a community member' },
  },
  503: {
    description: 'Discord guild membership could not be verified.',
    example: { message: 'Discord membership unavailable' },
  },
};

export const communityBotErrors = {
  401: {
    description: 'The bot credential was absent or invalid.',
    example: { message: 'Token not authorized' },
  },
  500: {
    description:
      'The community operation failed or the bot key is unavailable.',
    example: { message: 'Internal Server Error' },
  },
};

export const eventDatesExample = {
  firstDate: '2026-11-23',
  lastDate: '2026-11-29',
};

const startsAt = 1795402800000;

const endsAt = 1796007600000;

export const goalExample = {
  id: '22520fba-4be6-4b83-8755-5d45428ab1a2',
  guildId: exampleGuildId,
  target: 50,
  startsAt,
  endsAt,
  status: 'active',
};

export const challengeId = '3fc2dc66-26e6-4609-af38-e77c9808a46a';

export const challengeExample = {
  id: challengeId,
  guildId: exampleGuildId,
  creatorId: exampleUserId,
  patternId: 'letter_a',
  opensAt: startsAt,
  closesAt: startsAt + 86400000,
  status: 'open',
  participants: [exampleUserId],
  joined: true,
};

export const galleryExample = { weekKey: '2026-11-16', entries: [] };

export const goalSchema = z.object({
  id: requiredString,
  guildId: requiredString,
  target: z.number().int().positive(),
  startsAt: z.number(),
  endsAt: z.number(),
  status: z.enum(['scheduled', 'active', 'finalizing', 'completed', 'expired']),
});

export const challengeSchema = z.object({
  id: requiredString,
  guildId: requiredString,
  creatorId: z.string().nullable(),
  patternId: requiredString,
  opensAt: z.number(),
  closesAt: z.number(),
  status: z.enum(['open', 'closed']),
  participants: z.array(z.string()),
  joined: z.boolean(),
});

const bingoConditionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('participation'),
    target: z.number().int().positive(),
  }),
  z.object({
    kind: z.literal('pattern'),
    family: requiredString,
    target: z.number().int().positive(),
  }),
]);

export const bingoCardSchema = z.object({
  id: requiredString,
  guildId: requiredString,
  version: z.number().int().positive(),
  startsAt: z.number(),
  endsAt: z.number(),
  allowMulti: z.boolean(),
  status: z.enum(['scheduled', 'active', 'closed']),
  cells: z
    .array(z.object({ id: requiredString, condition: bingoConditionSchema }))
    .length(9),
  progress: z.object({
    counts: z.array(z.number().int().nonnegative()).length(9),
    filled: z.array(z.boolean()).length(9),
    lines: z.array(z.array(z.number().int().min(0).max(8)).length(3)),
    complete: z.boolean(),
  }),
});

export const bingoExample = {
  id: '9da53a03-c7c0-4296-a3b6-d6c8d7a63c13',
  guildId: exampleGuildId,
  version: 1,
  startsAt,
  endsAt,
  allowMulti: false,
  status: 'active',
  cells: [
    { id: 'participation_1', condition: { kind: 'participation', target: 1 } },
    {
      id: 'letter_1',
      condition: { kind: 'pattern', family: 'letter', target: 1 },
    },
    { id: 'participation_3', condition: { kind: 'participation', target: 3 } },
    {
      id: 'digit_1',
      condition: { kind: 'pattern', family: 'digit', target: 1 },
    },
    {
      id: 'shape_1',
      condition: { kind: 'pattern', family: 'shape', target: 1 },
    },
    {
      id: 'tetromino_1',
      condition: { kind: 'pattern', family: 'tetromino', target: 1 },
    },
    { id: 'participation_5', condition: { kind: 'participation', target: 5 } },
    {
      id: 'letter_2',
      condition: { kind: 'pattern', family: 'letter', target: 2 },
    },
    { id: 'participation_7', condition: { kind: 'participation', target: 7 } },
  ],
  progress: {
    counts: Array.from({ length: 9 }, () => 0),
    filled: Array.from({ length: 9 }, () => false),
    lines: [],
    complete: false,
  },
};

export const gallerySchema = z.object({
  weekKey: z.iso.date(),
  entries: z.array(
    z.object({
      userId: requiredString,
      family: requiredString,
      date: z.iso.date(),
      sourceAt: z.number(),
      patternId: requiredString,
      name: requiredString,
      evidence: wordlePatternEvidenceSchema,
    }),
  ),
});

export const notificationConfigSchema = z.object({
  channelId: z.string().min(1).nullable(),
  collective: z.boolean(),
  weekly: z.boolean(),
});

export const exampleChannelId = '345678901234567890';

export const notificationTags = ['Wordle notifications'] as const;

export const notificationConfigExample = {
  channelId: exampleChannelId,
  collective: true,
  weekly: true,
};

export const deliveryId = '24';

export const leaseId = '89db4463-d60a-455c-a9ce-3d509e890a6b';

export const notificationMessageId = '456789012345678901';

export const weeklyEventKey = 'weekly:2026-11-16';

export const notificationErrors = {
  401: {
    description: 'The bot credential was absent or invalid.',
    example: { message: 'Token not authorized' },
  },
  500: {
    description: 'The API failed to read or update the notification queue.',
    example: { message: 'Internal Server Error' },
  },
};

export const notificationGuildInput = {
  description: 'The guild ID did not pass validation.',
  example: { message: 'Invalid community' },
};

export const notificationBodyTooLarge = {
  description: 'The notification request exceeded the API JSON size limit.',
  example: { message: 'Request body too large' },
};

export const gameplayTags = ['Daily Wordle'] as const;

export const exampleDate = '2026-11-25';

export const examplePlayer = { guildId: exampleGuildId, userId: exampleUserId };

export const exampleGuess = {
  guess: 'carta',
  feedback: ['correct', 'present', 'present', 'absent', 'correct'],
};

export const exampleRequestId = 'e4307af4-82b1-4b6f-8ab0-08ae5b60bbbf';

export const exampleDraft = {
  date: exampleDate,
  rowIndex: 1,
  cells: ['c', 'a', '', '', ''],
  activeIndex: 2,
};

export const exampleStats = {
  wordDate: exampleDate,
  wordLength: 5,
  playersCount: 8,
  winnersCount: 4,
  avgAttempts: 3.5,
};

export const wordleBotErrors = {
  401: {
    description: 'The bot credential was absent or invalid.',
    example: { message: 'Token not authorized' },
  },
  500: {
    description:
      'The Wordle operation failed unexpectedly or the bot key was unavailable.',
    example: { message: 'Erro interno.' },
  },
};

export const wordleBodyTooLarge = {
  description: 'The JSON request exceeded the API body size limit.',
  example: { message: 'Request body too large' },
};

export const wordleGuildInput = {
  description: 'The guild or other route input did not pass validation.',
  example: { message: 'guildId é obrigatório.' },
};

export const wordlePlayerInput = {
  description: 'The user or guild identifier did not pass validation.',
  example: { message: 'userId e guildId são obrigatórios.' },
};

export const wordleAdminTags = ['Wordle administration'] as const;

export const exampleWord = {
  word: 'crava',
  wordDate: exampleDate,
  wordLength: 5,
};

export const exampleChannel = { channelId: exampleChannelId };

export const announcementIdentity = z.object({
  guildId: requiredString,
  userId: requiredString,
  wordDate: z.iso.date(),
});

export const announcementIdentityExample = {
  ...examplePlayer,
  wordDate: '2026-12-06',
};

export const announcementErrors = {
  ...wordleBotErrors,
  400: wordlePlayerInput,
  413: wordleBodyTooLarge,
};
