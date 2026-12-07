import { z } from 'zod';
import { defineContract, envelope } from '../../contract';
import {
  botSecurity,
  deliveryId,
  exampleChannelId,
  exampleGuild,
  leaseId,
  notificationBodyTooLarge,
  notificationConfigExample,
  notificationConfigSchema,
  notificationErrors,
  notificationGuildInput,
  notificationMessageId,
  notificationTags,
  weeklyEventKey,
} from './common';
import { guildParams, requiredString } from './schemas';

export const getNotificationConfig = defineContract({
  method: 'GET',
  path: '/api/wordle/admin/notifications/:guildId',
  params: guildParams,
  response: envelope(notificationConfigSchema),
  docs: {
    description:
      'Read the delivery channel and switches for collective milestones and weekly summaries. Unconfigured guilds return a null channel and both switches off.',
    tags: notificationTags,
    security: botSecurity,
    examples: { params: exampleGuild },
    success: {
      200: {
        description: 'Current notification settings for the guild.',
        example: { data: notificationConfigExample },
      },
    },
    errors: { ...notificationErrors, 400: notificationGuildInput },
  },
});

export const setNotificationConfig = defineContract({
  method: 'PUT',
  path: '/api/wordle/admin/notifications/:guildId',
  params: guildParams,
  body: notificationConfigSchema,
  response: envelope(notificationConfigSchema),
  docs: {
    description:
      'Replace the guild’s notification settings. Individual delivery requires a channel and at least one enabled event category.',
    tags: notificationTags,
    security: botSecurity,
    examples: { params: exampleGuild, body: notificationConfigExample },
    success: {
      200: {
        description: 'The saved channel and delivery switches.',
        example: { data: notificationConfigExample },
      },
    },
    errors: {
      ...notificationErrors,
      400: {
        description: 'The guild or notification settings failed validation.',
        example: { message: 'Invalid configuration' },
      },
      413: notificationBodyTooLarge,
    },
  },
});

export const claimNotification = defineContract({
  method: 'POST',
  path: '/api/wordle/admin/notifications/:guildId/claim',
  params: guildParams,
  response: envelope(
    z
      .object({
        id: requiredString,
        eventKey: requiredString,
        kind: z.enum(['page', 'goal', 'weekly']),
        payload: z.record(z.string(), z.string()),
        status: z.literal('sending'),
        leaseId: requiredString,
        channelId: requiredString,
      })
      .nullable(),
  ),
  docs: {
    description:
      'Reserve one eligible pending notification for Discord delivery. The claim returns a lease ID that the worker must submit when settling the attempt.',
    tags: notificationTags,
    security: botSecurity,
    examples: { params: exampleGuild },
    success: {
      200: {
        description:
          'A sending lease with its channel and event payload, or null when nothing is eligible.',
        example: {
          data: {
            id: deliveryId,
            eventKey: weeklyEventKey,
            kind: 'weekly',
            payload: { pages: '2', goals: '1', week: '2026-11-16' },
            status: 'sending',
            leaseId,
            channelId: exampleChannelId,
          },
        },
      },
    },
    errors: { ...notificationErrors, 400: notificationGuildInput },
  },
});

export const settleNotification = defineContract({
  method: 'POST',
  path: '/api/wordle/admin/notifications/:guildId/settle',
  params: guildParams,
  body: z.discriminatedUnion('result', [
    z.object({
      id: requiredString,
      leaseId: requiredString,
      result: z.literal('delivered'),
      messageId: requiredString,
    }),
    z.object({
      id: requiredString,
      leaseId: requiredString,
      result: z.enum(['not_sent', 'ambiguous', 'retry_later', 'skipped']),
    }),
  ]),
  response: envelope(z.object({ recorded: z.boolean() })),
  docs: {
    description:
      'Record a delivery outcome against the active lease. Delivered requires a Discord message ID, ambiguous moves the event to manual reconciliation, and not_sent releases it for another attempt. Retry-later and skip apply to weekly gallery deliveries.',
    tags: notificationTags,
    security: botSecurity,
    examples: {
      params: exampleGuild,
      body: {
        id: deliveryId,
        leaseId,
        result: 'delivered',
        messageId: notificationMessageId,
      },
    },
    success: {
      200: {
        description: 'True when the outcome changed a matching active lease.',
        example: { data: { recorded: true } },
      },
    },
    errors: {
      ...notificationErrors,
      400: {
        description:
          'The guild, lease, or result did not satisfy the settlement contract.',
        example: { message: 'Invalid delivery' },
      },
      413: notificationBodyTooLarge,
    },
  },
});

export const listUncertainNotifications = defineContract({
  method: 'GET',
  path: '/api/wordle/admin/notifications/:guildId/uncertain',
  params: guildParams,
  response: envelope(
    z.array(
      z.object({
        id: requiredString,
        kind: z.enum(['page', 'goal', 'weekly']),
        eventKey: requiredString,
        channelId: z.string().nullable(),
        startedAt: z.number().nullable(),
      }),
    ),
  ),
  docs: {
    description:
      'List deliveries whose Discord outcome is unknown so an operator can check the target channel before retrying.',
    tags: notificationTags,
    security: botSecurity,
    examples: { params: exampleGuild },
    success: {
      200: {
        description:
          'Uncertain events with their kind, channel, and attempt start time.',
        example: {
          data: [
            {
              id: deliveryId,
              kind: 'weekly',
              eventKey: weeklyEventKey,
              channelId: exampleChannelId,
              startedAt: 1795629600000,
            },
          ],
        },
      },
    },
    errors: { ...notificationErrors, 400: notificationGuildInput },
  },
});

export const resolveNotification = defineContract({
  method: 'POST',
  path: '/api/wordle/admin/notifications/:guildId/resolve',
  params: guildParams,
  body: z.discriminatedUnion('result', [
    z.object({
      id: requiredString,
      result: z.literal('found'),
      messageId: requiredString,
    }),
    z.object({ id: requiredString, result: z.literal('confirmed_absent') }),
  ]),
  response: envelope(z.object({ recorded: z.boolean() })),
  docs: {
    description:
      'Reconcile an uncertain event after checking Discord. Found records the existing message ID. Confirmed absent puts the event back into the pending queue.',
    tags: notificationTags,
    security: botSecurity,
    examples: {
      params: exampleGuild,
      body: {
        id: deliveryId,
        result: 'found',
        messageId: notificationMessageId,
      },
    },
    success: {
      200: {
        description:
          'True when the event was still uncertain and the reconciliation was applied.',
        example: { data: { recorded: true } },
      },
    },
    errors: {
      ...notificationErrors,
      400: {
        description:
          'The guild or reconciliation result did not pass validation.',
        example: { message: 'Invalid reconciliation' },
      },
      413: notificationBodyTooLarge,
    },
  },
});
