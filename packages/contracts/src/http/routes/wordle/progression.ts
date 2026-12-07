import { z } from 'zod';
import {
  wordleAchievementsOverviewSchema,
  wordleUserConfigSchema,
} from '../../../wordle';
import { defineContract, envelope } from '../../contract';
import {
  activitySecurity,
  botSecurity,
  communityMemberErrors,
  communityTags,
  configExample,
  exampleGuild,
  examplePlayer,
  playerBodyTooLarge,
  playerReadErrors,
  playerTags,
  rewardsExample,
  rewardsStateSchema,
  showcaseExample,
  wordleBotErrors,
  wordlePlayerInput,
} from './common';
import { guildParams, requiredString, userGuildParams } from './schemas';

export const getUserConfig = defineContract({
  method: 'GET',
  path: '/api/wordle/user-config',
  response: z.object({ data: wordleUserConfigSchema }),
  docs: {
    description:
      'Read the keyboard and sound preferences stored for the authenticated Activity user. New players receive defaults with all four options disabled.',
    tags: playerTags,
    security: activitySecurity,

    success: {
      200: {
        description: 'Current Terminhos input and audio preferences.',
        example: { data: configExample },
      },
    },
    errors: playerReadErrors,
  },
});

export const updateUserConfig = defineContract({
  method: 'PUT',
  path: '/api/wordle/user-config',
  body: wordleUserConfigSchema,
  response: z.object({ data: wordleUserConfigSchema }),
  docs: {
    description:
      'Replace the authenticated player’s keyboard and sound preferences. Arrow key navigation requires the space key option to be enabled.',
    tags: playerTags,
    security: activitySecurity,
    examples: { body: configExample },
    success: {
      200: {
        description: 'Saved input and audio preferences.',
        example: { data: configExample },
      },
    },
    errors: {
      ...playerReadErrors,
      400: {
        description:
          'Preferences must satisfy the keyboard option dependency and contain boolean values.',
        example: {
          message:
            'Wordle config fields must be booleans, and arrow keys require space.',
        },
      },
      413: playerBodyTooLarge,
    },
  },
});

export const getShowcase = defineContract({
  method: 'GET',
  path: '/api/wordle/showcase',
  response: envelope(z.array(requiredString).max(3)),
  docs: {
    description:
      'Read the authenticated player’s ordered achievement showcase. It can contain up to three unlocked achievements.',
    tags: playerTags,
    security: activitySecurity,

    success: {
      200: {
        description: 'Selected achievement IDs in display order.',
        example: { data: showcaseExample },
      },
    },
    errors: playerReadErrors,
  },
});

export const getRewards = defineContract({
  method: 'GET',
  path: '/api/wordle/rewards',
  response: envelope(rewardsStateSchema),
  docs: {
    description:
      'Reconcile the authenticated player’s eligible rewards, then read the owned IDs, equipped title and frame, and earned community goal badges.',
    tags: playerTags,
    security: activitySecurity,

    success: {
      200: {
        description: 'Current reward inventory and equipped items.',
        example: { data: rewardsExample },
      },
    },
    errors: playerReadErrors,
  },
});

export const updateReward = defineContract({
  method: 'PUT',
  path: '/api/wordle/rewards',
  body: z
    .object({
      kind: z.enum(['title', 'frame']),
      rewardId: requiredString.nullable(),
    })
    .strict(),
  response: envelope(rewardsStateSchema),
  docs: {
    description:
      'Equip an owned title or frame of the requested kind. Supply a null reward ID to clear that slot. The API reconciles the reward inventory before applying the change.',
    tags: playerTags,
    security: activitySecurity,
    examples: { body: { kind: 'frame', rewardId: null } },
    success: {
      200: {
        description: 'Reward inventory and updated equipped items.',
        example: { data: rewardsExample },
      },
    },
    errors: {
      ...playerReadErrors,
      400: {
        description:
          'The reward is unknown, does not match the slot, or is not owned by the authenticated player.',
        example: { message: 'Reward not owned' },
      },
      413: playerBodyTooLarge,
    },
  },
});

export const getAlbum = defineContract({
  method: 'GET',
  path: '/api/wordle/album/:guildId',
  params: guildParams,
  response: envelope(
    z.array(
      z.object({
        patternId: requiredString,
        family: requiredString,
        name: z.string(),
        icon: z.string(),
        mask: z.array(z.string()),
        contributorCount: z.number().int().nonnegative(),
        contributors: z.array(z.string()),
        familyMilestone: z
          .object({
            family: z.string(),
            patternIds: z.array(z.string()),
            completedAt: z.number(),
            revisedAt: z.number().nullable(),
            status: z.enum(['completed', 'revised']),
          })
          .nullable(),
        firstContribution: z
          .object({
            occurrenceId: z.string(),
            patternId: z.string(),
            userId: z.string(),
            occurredAt: z.number(),
          })
          .nullable(),
      }),
    ),
  ),
  docs: {
    description:
      'Read the guild’s pattern album, including masks, contributors, first contributions, and family milestones where available.',
    tags: communityTags,
    security: activitySecurity,
    examples: { params: exampleGuild },
    success: {
      200: {
        description:
          'Published album pages, or an empty list for a guild without pages.',
        example: { data: [] },
      },
    },
    errors: communityMemberErrors,
  },
});

export const updateShowcase = defineContract({
  method: 'PUT',
  path: '/api/wordle/showcase',
  body: z.object({ achievements: z.array(requiredString).max(3) }).strict(),
  response: envelope(z.array(requiredString).max(3)),
  docs: {
    description:
      'Replace the ordered showcase with up to three distinct achievements unlocked by the authenticated player. An empty list clears it.',
    tags: playerTags,
    security: activitySecurity,
    examples: { body: { achievements: showcaseExample } },
    success: {
      200: {
        description: 'Saved achievement IDs in display order.',
        example: { data: showcaseExample },
      },
    },
    errors: {
      ...playerReadErrors,
      400: {
        description:
          'The selection is malformed, contains duplicate IDs, or includes an achievement the player has not unlocked.',
        example: { message: 'Achievement not unlocked' },
      },
      413: playerBodyTooLarge,
    },
  },
});

export const getAchievements = defineContract({
  method: 'GET',
  path: '/api/wordle/achievements/:guildId/:userId',
  params: userGuildParams,
  response: envelope(wordleAchievementsOverviewSchema),
  docs: {
    description:
      'Read the player overview for display in Discord. When achievements are disabled, enabled is false, the collection is empty, and statistics remain available; showcase and cosmetics are omitted. Achievement evidence is filtered for public viewers and the response includes statistics, showcase, and equipped cosmetics.',
    tags: playerTags,
    security: botSecurity,
    examples: { params: examplePlayer },
    success: {
      200: {
        description: 'Public player overview in the requested guild context.',
        example: {
          data: {
            achievements: [],
            stats: {
              played: 0,
              wins: 0,
              winRate: 0,
              currentStreak: 0,
              bestStreak: 0,
              distribution: [0, 0, 0, 0, 0, 0, 0, 0],
            },
            showcase: [],
            cosmetics: { title: null, frame: null, badges: [] },
          },
        },
      },
    },
    errors: { ...wordleBotErrors, 400: wordlePlayerInput },
  },
});
