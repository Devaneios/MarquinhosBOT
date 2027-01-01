import { describe, expect, it, mock } from 'bun:test';

let pendingConfig: Promise<{ data: { channelId: string } }> | undefined;
const calls: { request: unknown; options: unknown }[] = [];
mock.module('@marquinhos/api-client/bot', () => ({
  callContract: async (
    _client: unknown,
    contract: { path: string },
    request: unknown,
    options: unknown,
  ) => {
    calls.push({ request, options });
    if (pendingConfig && contract.path.includes('/config/'))
      return pendingConfig;
    return {
      data: contract.path.includes('/stats/') ? { wordDate: '2026-11-01' } : {},
    };
  },
  HttpClient: class {
    interceptors = {
      request: { use: () => undefined },
      response: { use: () => undefined },
    };
  },
  HttpError: class extends Error {},
}));

const { submitWordleGuess, getWordleConfig, setWordleConfig } =
  await import('./wordleApi');

describe('Wordle bot guess retries', () => {
  it('uses a unique request id and opts into safe HTTP retries', async () => {
    calls.length = 0;
    await submitWordleGuess('user', 'guild', 'termo');
    expect(calls).toHaveLength(2);
    const call = calls[1];
    expect(call?.request).toMatchObject({
      body: {
        userId: 'user',
        guildId: 'guild',
        guess: 'termo',
        date: '2026-11-01',
      },
    });
    const request = call?.request;
    if (
      !request ||
      typeof request !== 'object' ||
      !('body' in request) ||
      !request.body ||
      typeof request.body !== 'object' ||
      !('requestId' in request.body)
    )
      throw new Error('Missing request id');
    expect(request.body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(call?.options).toEqual({ retries: 3 });
  });
});

it('keeps a channel disabled when an older modal read finishes after a save', async () => {
  const guild = 'concurrent-edit';
  const original = { channelId: 'old', nytChannelId: null };
  await setWordleConfig(guild, 'old', null, {
    channelId: null,
    nytChannelId: null,
  });
  let finish!: (value: { data: { channelId: string } }) => void;
  pendingConfig = new Promise((resolve) => {
    finish = resolve;
  });
  const read = getWordleConfig(guild, 'modal');
  pendingConfig = undefined;
  expect(calls.at(-1)?.options).toEqual({ timeout: 1000, retries: 0 });
  await setWordleConfig(guild, null, null, original);
  finish({ data: original });
  expect((await read).data.channelId).toBeNull();
  expect((await getWordleConfig(guild)).data.channelId).toBeNull();
});
