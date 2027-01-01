import { HttpError } from '@marquinhos/api-client/bot';
import { gameChannelsModal } from '@marquinhos/ui/gameChannels';
import { expect, it, mock } from 'bun:test';
import { ChannelType, type ModalSubmitInteraction } from 'discord.js';
const save = mock(async () => undefined);
mock.module('@marquinhos/services/wordle/wordleApi', () => ({
  setWordleConfig: save,
}));
const { GameChannelsHandler } = await import('./gameChannels');
const id = '123456789012345678';
async function submit(admin = true, allowed = true) {
  save.mockClear();
  const editReply = mock(async (content: string) => content);
  const interaction = {
    customId: gameChannelsModal({ channelId: id }).toJSON().custom_id,
    guildId: 'guild',
    client: { user: {} },
    inCachedGuild: () => true,
    memberPermissions: { has: () => admin },
    guild: {
      channels: {
        cache: new Map([
          [
            id,
            {
              type: ChannelType.GuildText,
              permissionsFor: () => ({ has: () => allowed }),
            },
          ],
        ]),
      },
    },
    fields: {
      getSelectedChannels: (key: string) =>
        key === 'nyt' ? { firstKey: () => id } : null,
    },
    deferReply: async () => undefined,
    editReply,
  } as unknown as ModalSubmitInteraction;
  await GameChannelsHandler.prototype.run(interaction);
  return editReply.mock.calls[0]?.[0];
}
it('submits both original and selected destinations, including cleared channels', async () => {
  await submit();
  expect(save).toHaveBeenCalledWith('guild', null, id, {
    channelId: id,
    nytChannelId: null,
  });
});
it('rejects missing permissions before saving', async () => {
  await submit(false);
  expect(save).not.toHaveBeenCalled();
  await submit(true, false);
  expect(save).not.toHaveBeenCalled();
});
it('asks administrators to reopen a stale modal', async () => {
  save.mockRejectedValueOnce(
    new HttpError('conflict', { response: { status: 409 } }),
  );
  expect(await submit()).toContain('Abra /admin termo canal novamente');
});
