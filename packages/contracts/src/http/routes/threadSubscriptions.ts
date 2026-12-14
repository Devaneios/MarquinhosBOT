import { z } from 'zod';
import { defineContract, envelope } from '../contract';

const id = z.string().regex(/^\d{17,20}$/);
export const alertMode = z.enum(['fallback', 'dm', 'mention']);
const guildId = '123456789012345678';
const channelId = '223456789012345678';
const userId = '323456789012345678';
const errors = {
  400: {
    description: 'Invalid Discord identifiers or subscription settings.',
    example: { message: 'Validation failed' },
  },
  401: {
    description: 'Invalid bot credential.',
    example: { message: 'Token not authorized' },
  },
  500: {
    description: 'Subscription storage unavailable.',
    example: { message: 'Unknown Error' },
  },
};
export const subscriptions = defineContract({
  method: 'POST',
  path: '/api/thread-subscriptions',
  body: z.object({
    guildId: id,
    userId: id,
    change: z
      .object({
        channelIds: z.array(id).min(1).max(25),
        mode: alertMode.nullable(),
      })
      .optional(),
  }),
  response: envelope(z.array(z.object({ channelId: id, mode: alertMode }))),
  docs: {
    description:
      'List the invoking member’s subscriptions. An optional change sets the selected channels only. Null removes them. The bot verifies Discord access.',
    tags: ['Thread subscriptions'],
    security: ['botBearer'],
    examples: {
      body: {
        guildId,
        userId,
        change: { channelIds: [channelId], mode: 'fallback' },
      },
    },
    success: {
      200: {
        description: 'Current channel preferences for this member.',
        example: { data: [{ channelId, mode: 'fallback' }] },
      },
    },
    errors: {
      ...errors,
      413: {
        description: 'Body too large.',
        example: { message: 'Request body too large' },
      },
    },
  },
});
export const subscribers = defineContract({
  method: 'GET',
  path: '/api/thread-subscriptions/:guildId/:channelId',
  params: z.object({ guildId: id, channelId: id }),
  response: envelope(z.array(z.object({ userId: id, mode: alertMode }))),
  docs: {
    description:
      'Find subscribers to a parent channel. The bot must verify current thread visibility before delivery.',
    tags: ['Thread subscriptions'],
    security: ['botBearer'],
    examples: { params: { guildId, channelId } },
    success: {
      200: {
        description: 'Subscriber identities and alert modes.',
        example: { data: [{ userId, mode: 'fallback' }] },
      },
    },
    errors,
  },
});
