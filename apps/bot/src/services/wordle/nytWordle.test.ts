import { expect, it, mock, spyOn } from 'bun:test';
import { ChannelType, type Client } from 'discord.js';
import { previousRecifeDate } from '../../commands/games/termoDate';
import { gameChannelsModal } from '../../ui/gameChannels';

const claim = mock(async () => true);
mock.module('./wordleApi', () => ({
  getWordleConfig: async () => ({ data: { nytChannelId: 'nyt' } }),
  claimNytWordle: claim,
}));
const { nytAnnouncer, nytReveal } = await import('./nytWordle');

it('opens two optional selectors with the configured defaults', () => {
  const id = '123456789012345678';
  const modal = gameChannelsModal({ channelId: id, nytChannelId: id }).toJSON();
  expect(modal.components).toHaveLength(2);
  for (const label of modal.components)
    expect(label).toMatchObject({
      component: {
        required: false,
        min_values: 0,
        max_values: 1,
        default_values: [{ id, type: 'channel' }],
      },
    });
});

it('rejects a mismatched edition and invalid solution', async () => {
  const date = previousRecifeDate();
  const fetch = spyOn(globalThis, 'fetch');
  for (const [print_date, solution] of [
    ['2099-01-01', 'mural'],
    [date, 'longer'],
  ]) {
    fetch.mockResolvedValueOnce(
      Response.json({ print_date, solution, days_since_launch: 926 }),
    );
    await expect(nytReveal(date)).rejects.toThrow();
  }
});

it('retries the source once, shares the PNG and skips inaccessible channels', async () => {
  const date = previousRecifeDate();
  const fetch = spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(
      Response.json({
        print_date: date,
        solution: 'mural',
        days_since_launch: 926,
      }),
    );
  const send = mock(async (_message: unknown) => undefined);
  const guild = (allowed: boolean) => ({
    channels: {
      fetch: async () => ({
        type: ChannelType.GuildText,
        permissionsFor: () => ({ has: () => allowed }),
        send,
      }),
    },
  });
  const run = nytAnnouncer({
    guilds: {
      cache: new Map([
        ['1', guild(false)],
        ['2', guild(true)],
        ['3', guild(true)],
      ]),
    },
  } as unknown as Client<true>);
  await run();
  expect(claim).not.toHaveBeenCalled();
  await run();
  await run();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(claim).toHaveBeenCalledTimes(2);
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[0]?.[0]).toBe(send.mock.calls[1]?.[0]);
}, 15000);
