import { expect, it, mock } from 'bun:test';
import { ChannelType, Events, type Guild } from 'discord.js';
import { EventEmitter } from 'node:events';
import { ActivityVoice } from './activityVoice';

function setup(allowed = true) {
  let active = true;
  let status: string | null = null;
  const put = mock(
    async (_path: string, { body }: { body: { status: string | null } }) => {
      status = body.status;
    },
  );
  const client = Object.assign(new EventEmitter(), {
    rest: { put },
    user: { id: 'bot' },
  });
  const send = mock(() =>
    client.emit(Events.Raw, {
      t: 'CHANNEL_INFO',
      d: { guild_id: 'guild', channels: [{ id: '42', status }] },
    }),
  );
  const guild = {
    id: 'guild',
    client,
    shard: { send },
    members: { me: { voice: { channelId: null } } },
    channels: {
      cache: new Map([
        [
          '42',
          {
            type: ChannelType.GuildVoice,
            id: '42',
            permissionsFor: () => ({ has: () => allowed }),
          },
        ],
      ]),
    },
  } as unknown as Guild;
  const voice = new ActivityVoice({
    getVoicePresence: async () => ({
      data: active
        ? [
            {
              channelId: '42',
              games: [
                { game: 'slots', count: 1 },
                { game: 'wordle', count: 2 },
              ],
            },
          ]
        : [],
    }),
  });
  return {
    put,
    send,
    client,
    refresh: () => voice.refresh(guild),
    stop: () => {
      active = false;
    },
    manual: (value: string) => {
      status = value;
    },
  };
}
it('uses channel info, groups counts, suppresses repeats and clears after expiry', async () => {
  const v = setup();
  await v.refresh();
  expect(v.send).toHaveBeenCalledWith({
    op: 43,
    d: { guild_id: 'guild', fields: ['status'] },
  });
  expect(v.put).toHaveBeenCalledWith('/channels/42/voice-status', {
    body: { status: '🎮 Marquinhos · Terminhos (2) · Caça-níqueis (1)' },
  });
  await v.refresh();
  expect(v.put).toHaveBeenCalledTimes(1);
  v.stop();
  await v.refresh();
  expect(v.put).toHaveBeenLastCalledWith('/channels/42/voice-status', {
    body: { status: null },
  });
  expect(v.client.listenerCount(Events.Raw)).toBe(0);
});
it('preserves existing manual text and a manual replacement on exit', async () => {
  const v = setup();
  v.manual('Conversa');
  await v.refresh();
  expect(v.put).not.toHaveBeenCalled();
  v.manual('');
  await v.refresh();
  expect(v.put).toHaveBeenCalledTimes(1);
  v.manual('Outro assunto');
  v.stop();
  await v.refresh();
  expect(v.put).toHaveBeenCalledTimes(1);
});

it('skips channels without permissions before requesting metadata', async () => {
  const v = setup(false);
  await v.refresh();
  expect(v.send).not.toHaveBeenCalled();
  expect(v.put).not.toHaveBeenCalled();
});

it('cleans an expired bot status after restart and preserves unrelated text', async () => {
  const v = setup();
  v.manual('🎮 Marquinhos · Terminhos (2)');
  v.stop();
  await v.refresh();
  expect(v.put).toHaveBeenCalledWith('/channels/42/voice-status', {
    body: { status: null },
  });
  const manual = setup();
  manual.manual('🎮 Marquinhos · aniversário');
  await manual.refresh();
  expect(manual.put).not.toHaveBeenCalled();
});
