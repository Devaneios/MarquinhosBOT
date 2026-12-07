import { z } from 'zod';
import { wordleAnnouncementDeliverySchema } from '../../../wordle';
import { defineContract, envelope } from '../../contract';
import {
  announcementErrors,
  announcementIdentity,
  announcementIdentityExample,
  botSecurity,
  exampleGuild,
  exampleUserId,
  wordleAdminTags,
  wordleBotErrors,
  wordleGuildInput,
} from './common';
import { guildParams, requiredString } from './schemas';

export const listAnnouncementDeliveries = defineContract({
  method: 'GET',
  path: '/api/wordle/announcement-deliveries/:guildId',
  params: guildParams,
  response: envelope(
    z.array(z.object({ userId: requiredString, wordDate: z.iso.date() })),
  ),
  docs: {
    description:
      'List up to 100 eligible win sends or achievement updates from today and the previous six dates in the configured Wordle timezone. Legacy claims, terminal missing messages, current leases and delivered revisions are excluded. Claim before writing to Discord.',
    tags: wordleAdminTags,
    security: botSecurity,
    examples: { params: exampleGuild },
    success: {
      200: {
        description: 'Pending win identities, oldest first.',
        example: { data: [{ userId: exampleUserId, wordDate: '2026-12-06' }] },
      },
    },
    errors: { ...wordleBotErrors, 400: wordleGuildInput },
  },
});

export const claimAnnouncementDelivery = defineContract({
  method: 'POST',
  path: '/api/wordle/announcement-deliveries/claim',
  body: announcementIdentity.extend({ channelId: requiredString }),
  response: envelope(
    z.object({ delivery: wordleAnnouncementDeliverySchema.nullable() }),
  ),
  docs: {
    description:
      'Acquire a 120-second exclusive, fenced claim and immutable destination. Null means ineligible, already delivered or leased. While achievements are enabled, includes every newly awarded achievement attributed to this global session, including pre-win awards; otherwise the win remains available with an empty achievement list. recoveryRequired initial sends must be located by nonce; an inconclusive lookup must never trigger another send. Discord nonce deduplication alone is insufficient after an outage.',
    tags: wordleAdminTags,
    security: botSecurity,
    examples: {
      body: { ...announcementIdentityExample, channelId: '123456789012345678' },
    },
    success: {
      200: {
        description: 'Claim snapshot or no work.',
        example: { data: { delivery: null } },
      },
    },
    errors: announcementErrors,
  },
});

export const completeAnnouncementDelivery = defineContract({
  method: 'POST',
  path: '/api/wordle/announcement-deliveries/complete',
  body: announcementIdentity.extend({
    claimToken: z.uuid(),
    messageId: requiredString,
    revision: requiredString,
  }),
  response: envelope(z.object({ completed: z.boolean() })),
  docs: {
    description:
      'Acknowledge the exact claimed revision after a successful send/edit or recovered send. Requires the current unexpired lease token. Later achievements remain pending. Tokens cannot acknowledge a different revision or replace an existing message.',
    tags: wordleAdminTags,
    security: botSecurity,
    examples: {
      body: {
        ...announcementIdentityExample,
        claimToken: '00000000-0000-4000-8000-000000000001',
        messageId: '123456789012345678',
        revision: 'revision',
      },
    },
    success: {
      200: {
        description: 'Whether this current claim was completed.',
        example: { data: { completed: true } },
      },
    },
    errors: announcementErrors,
  },
});

export const releaseAnnouncementDelivery = defineContract({
  method: 'POST',
  path: '/api/wordle/announcement-deliveries/release',
  body: announcementIdentity.extend({
    claimToken: z.uuid(),
    outcome: z.enum(['retry', 'uncertain', 'missing']),
  }),
  response: envelope(z.object({ released: z.boolean() })),
  docs: {
    description:
      'Release a current claim. retry is only for a definitive pre-send failure; uncertain requires locating the original before any retry; missing is terminal and must never create a replacement trophy message. Expired initial claims automatically require recovery.',
    tags: wordleAdminTags,
    security: botSecurity,
    examples: {
      body: {
        ...announcementIdentityExample,
        claimToken: '00000000-0000-4000-8000-000000000001',
        outcome: 'uncertain',
      },
    },
    success: {
      200: {
        description: 'Whether the current claim was released.',
        example: { data: { released: true } },
      },
    },
    errors: announcementErrors,
  },
});
