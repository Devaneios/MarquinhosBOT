import { afterEach, expect, it, mock, setSystemTime, spyOn } from 'bun:test';
import { ChannelType, type Guild } from 'discord.js';
import { previousRecifeDate } from '../games/termoDate';

const crossword = mock(async () => 'sent');
const ranking = mock(async () => 'empty');

const claim = mock(async () => ({ claimed: true, claimId: 'claim' }));
mock.module('@marquinhos/commands/games/termoClosing', () => ({
  sendTermoCrossword: crossword,
  sendTermoLeaderboard: ranking,
}));
mock.module('@marquinhos/ui/screens/nytWordle', () => ({
  nytWordleImage: async () => Buffer.from('png'),
}));
mock.module('@marquinhos/services/wordle/wordleApi', () => ({
  getWordleConfig: async () => ({
    data: { channelId: 'a', nytChannelId: 'b' },
  }),
  claimNytWordle: claim,
  releaseNytWordle: async () => true,
}));
const { announceYesterday } = await import('./announceYesterday');

function server(allowed = true) {
  spyOn(globalThis, 'fetch').mockResolvedValueOnce(
    Response.json({
      print_date: previousRecifeDate(),
      solution: 'mural',
      days_since_launch: 926,
    }),
  );
  const send = mock(async () => undefined);
  const fetch = mock(async (id: string) => ({
    id,
    type: ChannelType.GuildText,
    permissionsFor: () => ({ has: () => allowed }),
    send,
  }));
  const guild = {
    id: 'guild',
    client: { user: {} },
    channels: { fetch },
  } as unknown as Guild;
  return { send, fetch, guild };
}
afterEach(() => setSystemTime());

it('uses the same closed day for both channels across New Year', async () => {
  setSystemTime(new Date('2027-01-01T03:00:00Z'));
  const { guild, fetch, send } = server();
  const result = await announceYesterday(guild, 'ambos', false);
  expect(fetch.mock.calls).toEqual([['a'], ['b']]);
  expect(result).toContain('31/12/2026');
  for (const fn of [crossword, ranking])
    expect(fn).toHaveBeenCalledWith(
      guild.client,
      'guild',
      expect.objectContaining({ id: 'a' }),
      '2026-12-31',
    );
  expect(claim).toHaveBeenCalledWith('guild', 'b', '2026-12-31', false);
  expect(send).toHaveBeenCalledTimes(1);
});
it('only repeats a reserved NYT reveal when explicitly requested', async () => {
  const { guild, send, fetch } = server();
  claim.mockResolvedValueOnce({ claimed: false, claimId: '' });
  spyOn(globalThis, 'fetch').mockResolvedValueOnce(
    Response.json({
      print_date: previousRecifeDate(),
      solution: 'mural',
      days_since_launch: 926,
    }),
  );
  await announceYesterday(guild, 'nyt', false);
  expect(send).not.toHaveBeenCalled();
  await announceYesterday(guild, 'nyt', true);
  expect(send).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls).toEqual([['b'], ['b']]);
  expect(claim).toHaveBeenLastCalledWith(
    'guild',
    'b',
    previousRecifeDate(),
    true,
  );
});
it('checks channel permissions even for a resend', async () => {
  const { guild, send } = server(false);
  expect(await announceYesterday(guild, 'nyt', true)).toContain(
    'sem permissão',
  );
  expect(send).not.toHaveBeenCalled();
});
