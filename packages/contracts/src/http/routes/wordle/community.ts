import { z } from 'zod';
import { defineContract, envelope } from '../../contract';
import {
  activitySecurity,
  bingoCardSchema,
  bingoExample,
  botSecurity,
  challengeExample,
  challengeId,
  challengeSchema,
  communityBotErrors,
  communityMemberErrors,
  communityTags,
  eventDatesExample,
  exampleGuild,
  exampleUserId,
  galleryExample,
  gallerySchema,
  goalExample,
  goalSchema,
  playerBodyTooLarge,
} from './common';
import { guildParams, requiredString } from './schemas';

export const listGoals = defineContract({
  method: 'GET',
  path: '/api/wordle/goals/:guildId',
  params: guildParams,
  response: envelope(
    z.array(
      goalSchema.extend({
        progress: z.object({
          count: z.number().int().nonnegative(),
          contributors: z.array(z.string()),
        }),
      }),
    ),
  ),
  docs: {
    description:
      'Read the guild’s collective goals with counted progress and contributing players. The authenticated caller must be a member of that guild.',
    tags: communityTags,
    security: activitySecurity,
    examples: { params: exampleGuild },
    success: {
      200: {
        description: 'Community goals and progress per goal.',
        example: {
          data: [
            {
              ...goalExample,
              progress: { count: 1, contributors: [exampleUserId] },
            },
          ],
        },
      },
    },
    errors: communityMemberErrors,
  },
});

export const listChallenges = defineContract({
  method: 'GET',
  path: '/api/wordle/challenges/:guildId',
  params: guildParams,
  response: envelope(z.array(challengeSchema)),
  docs: {
    description:
      'Read a guild’s pattern challenges and whether the authenticated member has joined each one.',
    tags: communityTags,
    security: activitySecurity,
    examples: { params: exampleGuild },
    success: {
      200: {
        description:
          'Challenge windows, participants, and the caller’s join state.',
        example: { data: [challengeExample] },
      },
    },
    errors: communityMemberErrors,
  },
});

export const createChallenge = defineContract({
  method: 'POST',
  path: '/api/wordle/challenges/:guildId',
  params: guildParams,
  body: z
    .object({
      patternId: requiredString,
      closesAt: z.number().int().positive(),
    })
    .strict(),
  response: envelope(challengeSchema),
  docs: {
    description:
      'Start a guild challenge for a pattern the authenticated member has unlocked. The API checks the closing time and applies limits to open challenges and recent challenges by that member.',
    tags: communityTags,
    security: activitySecurity,
    examples: {
      params: exampleGuild,
      body: {
        patternId: challengeExample.patternId,
        closesAt: challengeExample.closesAt,
      },
    },
    success: {
      201: {
        description: 'Created challenge and its membership state.',
        example: { data: challengeExample },
      },
    },
    errors: {
      ...communityMemberErrors,
      400: {
        description:
          'The pattern, closing time, ownership, or creation limit did not permit this challenge.',
        example: { message: 'Pattern not unlocked' },
      },
      413: playerBodyTooLarge,
    },
  },
});

export const joinChallenge = defineContract({
  method: 'POST',
  path: '/api/wordle/challenges/:guildId/:challengeId/join',
  params: z.object({ guildId: requiredString, challengeId: requiredString }),
  response: envelope(z.object({ joined: z.literal(true) })),
  docs: {
    description:
      'Enroll the authenticated guild member in an open pattern challenge. A repeated join is treated as the same membership.',
    tags: communityTags,
    security: activitySecurity,
    examples: { params: { ...exampleGuild, challengeId } },
    success: {
      200: {
        description: 'The member is enrolled in the challenge.',
        example: { data: { joined: true } },
      },
    },
    errors: {
      ...communityMemberErrors,
      400: {
        description:
          'The challenge was missing, closed, or invalid for this guild.',
        example: { message: 'Challenge closed or missing' },
      },
    },
  },
});

export const listBingo = defineContract({
  method: 'GET',
  path: '/api/wordle/bingo/:guildId',
  params: guildParams,
  response: envelope(z.array(bingoCardSchema)),
  docs: {
    description:
      'Read the guild’s bingo cards, public cell conditions, and collective progress, including filled lines.',
    tags: communityTags,
    security: activitySecurity,
    examples: { params: exampleGuild },
    success: {
      200: {
        description:
          'Cards for the guild with nine cells each and progress snapshots.',
        example: { data: [bingoExample] },
      },
    },
    errors: communityMemberErrors,
  },
});

export const createBingo = defineContract({
  method: 'POST',
  path: '/api/wordle/admin/bingo',
  body: z
    .object({
      guildId: requiredString,
      firstDate: z.iso.date(),
      lastDate: z.iso.date(),
      allowMulti: z.boolean(),
    })
    .strict(),
  response: envelope(bingoCardSchema),
  docs: {
    description:
      'Publish a new bingo card for an inclusive Wordle calendar date range. The allowMulti flag controls whether a single qualifying event may contribute to multiple cells.',
    tags: communityTags,
    security: botSecurity,
    examples: {
      body: { ...exampleGuild, ...eventDatesExample, allowMulti: false },
    },
    success: {
      201: {
        description: 'New card with generated conditions and current progress.',
        example: { data: bingoExample },
      },
    },
    errors: {
      ...communityBotErrors,
      400: {
        description: 'The guild, date range, or card options are invalid.',
        example: { message: 'Invalid bingo dates' },
      },
      413: playerBodyTooLarge,
    },
  },
});

export const getGallery = defineContract({
  method: 'GET',
  path: '/api/wordle/gallery/:guildId',
  params: guildParams,
  response: envelope(gallerySchema),
  docs: {
    description:
      'Read the pattern gallery for the most recent completed Wordle week in this guild. Access requires current Discord guild membership.',
    tags: communityTags,
    security: activitySecurity,
    examples: { params: exampleGuild },
    success: {
      200: {
        description: 'Gallery for the completed week, which can be empty.',
        example: { data: galleryExample },
      },
    },
    errors: communityMemberErrors,
  },
});

export const getBotGallery = defineContract({
  method: 'GET',
  path: '/api/wordle/admin/gallery/:guildId',
  params: guildParams,
  query: z.object({ week: z.iso.date() }),
  response: envelope(gallerySchema),
  docs: {
    description:
      'Read pattern evidence for a selected completed Wordle week so the bot can render a guild recap. Use the Monday date as the week key.',
    tags: communityTags,
    security: botSecurity,
    examples: { params: exampleGuild, query: { week: galleryExample.weekKey } },
    success: {
      200: {
        description: 'Guild gallery for the selected week.',
        example: { data: galleryExample },
      },
    },
    errors: {
      ...communityBotErrors,
      400: {
        description:
          'The week key is invalid or the requested week has not closed.',
        example: { message: 'Gallery week is still open' },
      },
    },
  },
});

export const createGoal = defineContract({
  method: 'POST',
  path: '/api/wordle/admin/goals',
  body: z
    .object({
      guildId: requiredString,
      target: z.number().int().positive().max(100000),
      firstDate: z.iso.date(),
      lastDate: z.iso.date(),
    })
    .strict(),
  response: envelope(goalSchema),
  docs: {
    description:
      'Schedule a collective guild goal with a target and an inclusive Wordle calendar date range. The API stores the corresponding start and end instants.',
    tags: communityTags,
    security: botSecurity,
    examples: {
      body: {
        ...exampleGuild,
        ...eventDatesExample,
        target: goalExample.target,
      },
    },
    success: {
      201: {
        description: 'The created community goal.',
        example: { data: goalExample },
      },
    },
    errors: {
      ...communityBotErrors,
      400: {
        description:
          'The guild, target, or goal dates did not pass validation.',
        example: { message: 'Invalid goal dates or target' },
      },
      413: playerBodyTooLarge,
    },
  },
});
