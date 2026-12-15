import { expect, it, mock, spyOn } from 'bun:test';
import { ChannelType } from 'discord.js';

const apiStub = {
  getWordleAchievements: async () => ({ data: {} }),
};

// Module mocks snapshot their exports at import time, so the mocked module
// exports a stable wrapper that looks the stub up on every call. Tests keep
// spying on the stub member.
mock.module('@marquinhos/services/wordle/wordleApi', () => ({
  getWordleAchievements: (...args: unknown[]) =>
    (apiStub.getWordleAchievements as (...a: unknown[]) => unknown)(...args),
}));

const { TermoShareButtonHandler } = await import('./termoShareButton');

it('does not publish another player’s preview', async () => {
  const send = mock(async () => undefined);
  const reply = mock(async () => undefined);
  const interaction = {
    guildId: 'g',
    guild: {
      channels: { fetch: async () => ({ type: ChannelType.GuildText, send }) },
    },
    user: { id: 'other' },
    reply,
    message: { id: 'message' },
  };
  await TermoShareButtonHandler.prototype.run.call({}, interaction as never, {
    userId: 'owner',
    channelId: 'channel',
    achievementId: 'one',
  });
  expect(send).not.toHaveBeenCalled();
  expect(reply).toHaveBeenCalledTimes(1);
});

it('does not publish where the player lacks channel permission', async () => {
  const send = mock(async () => undefined);
  const editReply = mock(async () => undefined);
  const interaction = {
    guildId: 'g',
    guild: {
      channels: {
        fetch: async () => ({
          type: ChannelType.GuildText,
          permissionsFor: () => ({ has: () => false }),
          send,
        }),
      },
    },
    user: { id: 'owner' },
    message: { id: 'message' },
    deferUpdate: async () => undefined,
    editReply,
  };
  await TermoShareButtonHandler.prototype.run.call({}, interaction as never, {
    userId: 'owner',
    channelId: 'channel',
    achievementId: 'one',
  });
  expect(send).not.toHaveBeenCalled();
  expect(editReply).toHaveBeenCalledTimes(2);
});

it('publishes the unlocked achievement only after confirmation', async () => {
  const spy = spyOn(apiStub, 'getWordleAchievements').mockResolvedValue({
    data: {
      achievements: [
        {
          id: 'one',
          name: 'Primeira',
          description: 'Uma conquista',
          icon: '🏆',
          rarity: 'common',
          rewardXp: 0,
          family: 'wins',
          hidden: false,
          unlockedAt: '2026-10-01T12:00:00.000Z',
          progress: null,
          holdersPercent: null,
        },
      ],
      stats: {
        played: 1,
        wins: 1,
        winRate: 100,
        currentStreak: 1,
        bestStreak: 1,
        distribution: [0, 1, 0, 0, 0, 0, 0, 0],
      },
    },
  } as never);
  const send = mock(async () => undefined);
  const channel = {
    id: 'channel',
    type: ChannelType.GuildText,
    permissionsFor: () => ({ has: () => true }),
    send,
  };
  const interaction = {
    guildId: 'g',
    guild: {
      channels: { fetch: async () => channel },
      members: {
        fetch: async () => ({
          displayName: 'Ana',
          displayAvatarURL: () => 'https://cdn/ana.png',
        }),
      },
    },
    client: { user: null },
    user: {
      id: 'owner',
      displayName: 'Ana',
      displayAvatarURL: () => 'https://cdn/ana.png',
    },
    message: { id: 'message-success' },
    deferUpdate: async () => undefined,
    editReply: async () => undefined,
  };
  await TermoShareButtonHandler.prototype.run.call({}, interaction as never, {
    userId: 'owner',
    channelId: 'channel',
    achievementId: 'one',
  });
  expect(send).toHaveBeenCalledTimes(1);
  expect(spy).toHaveBeenCalledTimes(2);
  spy.mockRestore();
});
