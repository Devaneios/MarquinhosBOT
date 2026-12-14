import { expect, it, mock } from 'bun:test';
import { ChannelType, type Guild, type ThreadChannel } from 'discord.js';
import { topicModal, topicPanel } from '../ui/topics';
import { notifySubscribers } from './threadCreate';

const channelId = '123456789012345678';
it('serializes the shortcut, mode defaults and removal panel for Discord', () => {
  const modal = topicModal(channelId, 'mention').toJSON();
  expect(JSON.stringify(modal)).toContain(channelId);
  expect(JSON.stringify(modal)).toContain('"value":"mention"');
  const guild = {
    name: 'Test',
    channels: {
      cache: new Map([
        [channelId, { name: 'geral', type: ChannelType.GuildText }],
      ]),
    },
  } as unknown as Guild;
  const panel = topicPanel(
    guild,
    channelId,
    [{ channelId, mode: 'dm' }],
    0,
    true,
  );
  expect(panel.components.map((row) => row.toJSON())).toHaveLength(2);
  expect(panel.embeds[0].toJSON().fields?.[0].name).toBe('Somente DM');
});

function fixture(
  mode: 'dm' | 'fallback' | 'mention',
  code?: number,
  visible = true,
) {
  const dm = mock(
    async (payload: import('discord.js').MessageCreateOptions) => {
      JSON.stringify(payload);
      if (code) throw Object.assign(new Error('discord'), { code });
    },
  );
  const send = mock(async () => undefined);
  const thread = {
    id: 't',
    name: 'Novidades',
    parentId: channelId,
    guildId: 'g',
    type: ChannelType.PublicThread,
    url: 'https://discord.com/channels/g/t',
    guild: { name: 'Test', members: { fetch: async () => ({ send: dm }) } },
    permissionsFor: () => ({ has: () => visible }),
    send,
  } as unknown as ThreadChannel;
  const api = { threadSubscribers: mock(async () => [{ userId: 'u', mode }]) };
  return { thread, api, send, dm };
}
it('skips existing threads, private threads and lost access', async () => {
  const { thread, api, dm, send } = fixture('fallback', undefined, false);
  await notifySubscribers(thread, false, api);
  await notifySubscribers(
    { ...thread, type: ChannelType.PrivateThread } as ThreadChannel,
    true,
    api,
  );
  expect(api.threadSubscribers).not.toHaveBeenCalled();
  await notifySubscribers(thread, true, api);
  expect(dm).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});
for (const [mode, code, dms, mentions] of [
  ['fallback', undefined, 1, 0],
  ['fallback', 50007, 1, 1],
  ['fallback', 50013, 1, 0],
  ['dm', 50007, 1, 0],
  ['mention', undefined, 0, 1],
] as const) {
  it(`delivers ${mode} with Discord result ${code}`, async () => {
    const { thread, api, dm, send } = fixture(mode, code);
    await notifySubscribers(thread, true, api);
    expect(api.threadSubscribers).toHaveBeenCalledWith('g', channelId);
    expect(dm).toHaveBeenCalledTimes(dms);
    if (dms) {
      const payload = JSON.stringify(dm.mock.calls[0][0]);
      expect(payload).toContain(thread.url);
      expect(payload).toContain(`topics:stop:g:${channelId}`);
    }
    expect(send).toHaveBeenCalledTimes(mentions);
    if (mentions)
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({
          allowedMentions: { users: ['u'], parse: [] },
        }),
      );
  });
}
