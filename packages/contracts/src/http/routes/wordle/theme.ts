import { z } from 'zod';
import { wordleThemeSchema } from '../../../wordle';
import { defineContract, envelope } from '../../contract';
import {
  activitySecurity,
  botSecurity,
  communityBotErrors,
  communityMemberErrors,
  communityTags,
  exampleGuild,
} from './common';
import { guildParams } from './schemas';

const state = z.object({ theme: wordleThemeSchema });
const example = { data: { theme: 'christmas' as const } };
const forbidden = {
  403: {
    description: 'Only guild administrators can change the theme.',
    example: { message: 'Administrator permission required' },
  },
  503: {
    description: 'Discord permissions could not be verified.',
    example: { message: 'Discord permissions unavailable' },
  },
};
export const getTheme = defineContract({
  method: 'GET',
  path: '/api/wordle/theme/:guildId',
  params: guildParams,
  response: envelope(state),
  docs: {
    description: 'Read the server theme for Terminhos.',
    tags: communityTags,
    security: activitySecurity,
    examples: { params: exampleGuild },
    success: {
      200: { description: 'Current theme, defaulting to default.', example },
    },
    errors: communityMemberErrors,
  },
});
export const manageTheme = defineContract({
  method: 'GET',
  path: '/api/wordle/theme/:guildId/manage',
  params: guildParams,
  response: envelope(state),
  docs: {
    description: 'Verify administrator access and read the current theme.',
    tags: communityTags,
    security: activitySecurity,
    examples: { params: exampleGuild },
    success: { 200: { description: 'Current theme.', example } },
    errors: { ...communityMemberErrors, ...forbidden },
  },
});
export const updateTheme = defineContract({
  method: 'PUT',
  path: '/api/wordle/theme/:guildId',
  params: guildParams,
  body: state,
  response: envelope(state),
  docs: {
    description: 'Change the server theme as a Discord administrator.',
    tags: communityTags,
    security: activitySecurity,
    examples: { params: exampleGuild, body: example.data },
    success: { 200: { description: 'Saved theme.', example } },
    errors: { ...communityMemberErrors, ...forbidden },
  },
});
export const getBotTheme = defineContract({
  method: 'GET',
  path: '/api/wordle/admin/theme/:guildId',
  params: guildParams,
  response: envelope(state),
  docs: {
    description: 'Read the theme for bot rendering.',
    tags: communityTags,
    security: botSecurity,
    examples: { params: exampleGuild },
    success: { 200: { description: 'Current theme.', example } },
    errors: communityBotErrors,
  },
});
export const updateBotTheme = defineContract({
  method: 'PUT',
  path: '/api/wordle/admin/theme/:guildId',
  params: guildParams,
  body: state,
  response: envelope(state),
  docs: {
    description: 'Save a theme selected by a bot-verified administrator.',
    tags: communityTags,
    security: botSecurity,
    examples: { params: exampleGuild, body: example.data },
    success: { 200: { description: 'Saved theme.', example } },
    errors: {
      ...communityBotErrors,
      400: {
        description: 'Invalid theme or guild.',
        example: { message: 'Invalid theme' },
      },
    },
  },
});
