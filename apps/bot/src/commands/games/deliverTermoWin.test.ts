import type { WordleAnnouncementDelivery } from '@marquinhos/contracts/wordle';
import { expect, it, mock } from 'bun:test';
import { EmbedBuilder } from 'discord.js';
import { ACHIEVEMENT_EMBED_FOOTER } from './announceTermoWin';
import {
  buildTermoAchievementEdit,
  deliverTermoWin,
  recoverTermoWinMessage,
} from './deliverTermoWin';

const delivery: WordleAnnouncementDelivery = {
  userId: 'u',
  wordDate: '2026-12-06',
  guesses: [],
  attempts: 3,
  achievements: [],
  revision: 'rev1',
  claimToken: '00000000-0000-4000-8000-000000000001',
  nonce: '123',
  channelId: 'original-channel',
  messageId: null,
  recoveryRequired: false,
  createdAt: 1000,
};
function setup(snapshot: WordleAnnouncementDelivery | null = delivery) {
  const complete = mock(async (_body: unknown) => ({
    data: { completed: true },
  }));
  const release = mock(async (_body: unknown) => ({
    data: { released: true },
  }));
  const claim = mock(async (_body: unknown) => ({
    data: { delivery: snapshot },
  }));
  const api = {
    claimWordleAnnouncementDelivery: claim,
    completeWordleAnnouncementDelivery: complete,
    releaseWordleAnnouncementDelivery: release,
  };
  const transport = {
    send: mock(async (_delivery: WordleAnnouncementDelivery) => ({
      id: 'message',
    })),
    update: mock(async (_id: string, _delivery: WordleAnnouncementDelivery) => {
      // The fake external edit succeeds without changing a real Discord message.
    }),
    recover: mock(
      async (_delivery: WordleAnnouncementDelivery): Promise<string | null> =>
        null,
    ),
  };
  const run = () =>
    deliverTermoWin({
      api,
      guildId: 'g',
      userId: 'u',
      wordDate: delivery.wordDate,
      channelId: 'new-config-channel',
      transport,
    });
  return { api, transport, run };
}
it('does no Discord work when another worker owns the claim', async () => {
  const test = setup(null);
  expect(await test.run()).toBe(false);
  expect(test.transport.send).not.toHaveBeenCalled();
  expect(test.transport.update).not.toHaveBeenCalled();
});
it('claims before sending and acknowledges the exact snapshot and immutable destination', async () => {
  const test = setup();
  expect(await test.run()).toBe(true);
  expect(test.transport.send).toHaveBeenCalledWith(delivery);
  expect(test.api.completeWordleAnnouncementDelivery).toHaveBeenCalledWith({
    guildId: 'g',
    userId: 'u',
    wordDate: delivery.wordDate,
    claimToken: delivery.claimToken,
    revision: 'rev1',
    messageId: 'message',
  });
});
it('updates late achievements on the same message without sending a second result', async () => {
  const snapshot = { ...delivery, messageId: 'original', revision: 'rev2' };
  const test = setup(snapshot);
  expect(await test.run()).toBe(true);
  expect(test.transport.send).not.toHaveBeenCalled();
  expect(test.transport.update).toHaveBeenCalledWith('original', snapshot);
});
it('recovers an uncertain original and updates it before acknowledgement', async () => {
  const snapshot = { ...delivery, recoveryRequired: true };
  const test = setup(snapshot);
  test.transport.recover.mockResolvedValue('found');
  expect(await test.run()).toBe(true);
  expect(test.transport.send).not.toHaveBeenCalled();
  expect(test.transport.update).toHaveBeenCalledWith('found', snapshot);
});
it('never resends an uncertain original when history cannot positively identify it', async () => {
  const test = setup({ ...delivery, recoveryRequired: true });
  expect(await test.run()).toBe(false);
  expect(test.transport.send).not.toHaveBeenCalled();
  expect(test.api.releaseWordleAnnouncementDelivery).toHaveBeenCalledWith(
    expect.objectContaining({ outcome: 'uncertain' }),
  );
});
it('marks an ambiguous initial send uncertain and a missing original terminal', async () => {
  const test = setup();
  test.transport.send.mockRejectedValue(new Error('timeout'));
  expect(await test.run()).toBe(false);
  expect(test.api.releaseWordleAnnouncementDelivery).toHaveBeenCalledWith(
    expect.objectContaining({ outcome: 'uncertain' }),
  );
  const missing = setup({ ...delivery, messageId: 'gone' });
  missing.transport.update.mockRejectedValue({ code: 10008 });
  expect(await missing.run()).toBe(false);
  expect(missing.transport.send).not.toHaveBeenCalled();
  expect(missing.api.releaseWordleAnnouncementDelivery).toHaveBeenCalledWith(
    expect.objectContaining({ outcome: 'missing' }),
  );
});
it('requires recovery after a successful send whose acknowledgement failed', async () => {
  const test = setup();
  test.api.completeWordleAnnouncementDelivery.mockRejectedValue(
    new Error('ack timeout'),
  );
  expect(await test.run()).toBe(false);
  expect(test.transport.send).toHaveBeenCalledTimes(1);
  expect(test.api.releaseWordleAnnouncementDelivery).toHaveBeenCalledWith(
    expect.objectContaining({ outcome: 'uncertain' }),
  );
  test.api.claimWordleAnnouncementDelivery.mockResolvedValue({
    data: { delivery: { ...delivery, recoveryRequired: true } },
  });
  test.api.completeWordleAnnouncementDelivery.mockResolvedValue({
    data: { completed: true },
  });
  test.transport.recover.mockResolvedValue('message');
  expect(await test.run()).toBe(true);
  expect(test.transport.send).toHaveBeenCalledTimes(1);
});
it('preserves primary embeds, unrelated attachments and components by omission when replacing the own collage', () => {
  const primary = {
    title: 'Win',
    image: { url: 'attachment://resultado.png' },
  };
  const unrelated = { title: 'Other' };
  const edit = buildTermoAchievementEdit(
    {
      embeds: [
        primary,
        { footer: { text: ACHIEVEMENT_EMBED_FOOTER } },
        unrelated,
      ],
      attachments: [
        { id: 'result', name: 'resultado.png' },
        { id: 'old', name: 'conquistas.png' },
        { id: 'other', name: 'other.png' },
      ],
    },
    { embed: new EmbedBuilder().setTitle('New awards'), files: [] },
  );
  expect(edit.embeds).toEqual([primary, unrelated, expect.any(EmbedBuilder)]);
  expect(edit.attachments).toEqual([{ id: 'result' }, { id: 'other' }]);
  expect(edit).not.toHaveProperty('components');
  expect(edit).not.toHaveProperty('content');
});
it('recovers only matching nonce and bot author, pages bounded history and stops before creation', async () => {
  const page = mock(async (before?: string) =>
    before
      ? [{ id: 'old', nonce: '123', authorId: 'bot', createdTimestamp: 0 }]
      : [
          {
            id: 'wrong-author',
            nonce: '123',
            authorId: 'someone',
            createdTimestamp: 3000,
          },
          { id: 'found', nonce: 123, authorId: 'bot', createdTimestamp: 2000 },
        ],
  );
  expect(await recoverTermoWinMessage(delivery, 'bot', page)).toBe('found');
  const old = mock(async () => [
    { id: 'old', nonce: null, authorId: 'bot', createdTimestamp: 0 },
  ]);
  expect(await recoverTermoWinMessage(delivery, 'bot', old)).toBeNull();
  expect(old).toHaveBeenCalledTimes(1);
});

it('removes the own awards on a disabled snapshot without touching the original result', () => {
  const primary = {
    title: 'Win',
    image: { url: 'attachment://resultado.png' },
  };
  const edit = buildTermoAchievementEdit(
    {
      embeds: [primary, { footer: { text: ACHIEVEMENT_EMBED_FOOTER } }],
      attachments: [
        { id: 'result', name: 'resultado.png' },
        { id: 'old', name: 'conquistas.png' },
      ],
    },
    null,
  );
  expect(edit.embeds).toEqual([primary]);
  expect(edit.attachments).toEqual([{ id: 'result' }]);
  expect(edit.files).toEqual([]);
});

it('retries an edit failure against the existing original instead of creating a new message', async () => {
  const test = setup({ ...delivery, messageId: 'original' });
  test.transport.update.mockRejectedValueOnce(new Error('network failure'));
  expect(await test.run()).toBe(false);
  expect(test.api.releaseWordleAnnouncementDelivery).toHaveBeenCalledWith(
    expect.objectContaining({ outcome: 'retry' }),
  );
  expect(await test.run()).toBe(true);
  expect(test.transport.send).not.toHaveBeenCalled();
  expect(test.transport.update).toHaveBeenCalledTimes(2);
});

it('leaves a declined acknowledgement recoverable instead of assuming delivery completed', async () => {
  const test = setup();
  test.api.completeWordleAnnouncementDelivery.mockResolvedValue({
    data: { completed: false },
  });
  expect(await test.run()).toBe(false);
  expect(test.api.releaseWordleAnnouncementDelivery).toHaveBeenCalledWith(
    expect.objectContaining({ outcome: 'uncertain' }),
  );
});

it('bounds an inconclusive recovery scan at ten pages and follows the oldest message cursor', async () => {
  let cursor = 10000;
  const page = mock(async (_before?: string) =>
    Array.from({ length: 100 }, () => ({
      id: String(cursor--),
      nonce: null,
      authorId: 'bot',
      createdTimestamp: 2000,
    })),
  );
  expect(await recoverTermoWinMessage(delivery, 'bot', page)).toBeNull();
  expect(page).toHaveBeenCalledTimes(10);
  expect(page.mock.calls[1]?.[0]).toBe('9901');
});
