import { expect, it, mock, spyOn } from 'bun:test';
import { ChannelType, type Client } from 'discord.js';
import { previousRecifeDate } from '../../commands/games/termoDate';
import { gameChannelsModal } from '../../ui/gameChannels';

const claim = mock(async () => ({ claimed: true, claimId: 'token' }));
const release = mock(async () => true);
const config = mock(async () => ({ data: { nytChannelId: 'nyt' } }));
mock.module('./wordleApi', () => ({
  getWordleConfig: config,
  releaseNytWordle: release,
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
  const send = mock(
    async (_message: { files: unknown; nonce: string }) => undefined,
  );
  const guild = (allowed: boolean) => ({
    id: 'guild',
    client: { user: {} },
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
  expect(config).toHaveBeenNthCalledWith(1, 'guild', false);
  await run();
  await run();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(claim).toHaveBeenCalledTimes(2);
  expect(send).toHaveBeenCalledTimes(2);
  const [first, second] = send.mock.calls.map(([message]) => message);
  expect(first?.files).toBe(second?.files);
  for (const message of [first, second])
    expect(message).toMatchObject({
      enforceNonce: true,
      nonce: expect.stringMatching(/^[a-f0-9]{24}$/),
    });
  expect(first?.nonce).not.toBe(second?.nonce);
}, 15000);

function delivery() {
  let allowed = true;
  const send = mock(async () => undefined);
  const permissions = mock(() => allowed);
  const guild = {
    id: 'g',
    client: { user: {} },
    channels: {
      fetch: async () => ({
        type: ChannelType.GuildText,
        permissionsFor: () => ({ has: permissions }),
        send,
      }),
    },
  };
  const client = {
    guilds: { cache: new Map([['g', guild]]) },
  } as unknown as Client<true>;
  const fetch = spyOn(globalThis, 'fetch');
  for (let i = 0; i < 2; i++)
    fetch.mockResolvedValueOnce(
      Response.json({
        print_date: previousRecifeDate(),
        solution: 'mural',
        days_since_launch: 926,
      }),
    );
  claim.mockClear();
  release.mockClear();
  return {
    send,
    permissions,
    setAllowed: (value: boolean) => {
      allowed = value;
    },
    start: () => nytAnnouncer(client),
  };
}

it('releases a confirmed rejection and retries after restart', async () => {
  const { send, start } = delivery();
  send.mockRejectedValueOnce({ status: 403 });
  await start()();
  expect(release).toHaveBeenCalledWith('g', 'token');
  await start()();
  expect(send).toHaveBeenCalledTimes(2);
});

it('keeps uncertain deliveries reserved across a restart', async () => {
  const { send, start } = delivery();
  send.mockRejectedValueOnce({ status: 408 });
  await start()();
  expect(release).not.toHaveBeenCalled();
  claim.mockResolvedValueOnce({ claimed: false, claimId: '' });
  await start()();
  expect(send).toHaveBeenCalledTimes(1);
});

it('retries restored permissions and stops after success', async () => {
  const { setAllowed, send, start } = delivery();
  const run = start();
  setAllowed(false);
  await run();
  expect(claim).not.toHaveBeenCalled();
  setAllowed(true);
  await run();
  await run();
  expect(send).toHaveBeenCalledTimes(1);
});

it('bounds retries for an inaccessible channel', async () => {
  const { setAllowed, permissions, start } = delivery();
  setAllowed(false);
  const run = start();
  for (let i = 0; i < 10; i++) await run();
  expect(permissions).toHaveBeenCalledTimes(7);
});

it('retries the new destination when the channel changes before claiming', async () => {
  const { send, start } = delivery();
  const run = start();
  const moved = { data: { nytChannelId: 'new' } };
  config
    .mockResolvedValueOnce({ data: { nytChannelId: 'old' } })
    .mockResolvedValueOnce(moved)
    .mockResolvedValueOnce(moved);
  claim.mockResolvedValueOnce({ claimed: false, claimId: '' });
  await run();
  expect(send).not.toHaveBeenCalled();
  await run();
  await run();
  expect(claim).toHaveBeenCalledTimes(2);
  expect(claim).toHaveBeenNthCalledWith(
    1,
    'g',
    'old',
    previousRecifeDate(),
    false,
  );
  expect(claim).toHaveBeenNthCalledWith(
    2,
    'g',
    'new',
    previousRecifeDate(),
    false,
  );
  expect(send).toHaveBeenCalledTimes(1);
});
