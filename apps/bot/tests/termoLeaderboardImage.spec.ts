import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test';

const wordleStub = {
  getWordleLeaderboard: async () => ({ data: [], groupStreak: 0 }),
  getWordleStats: async () => ({ data: {} }),
};

// Module mocks snapshot their exports at import time, so the mocked module
// exports stable wrappers that look the stub up on every call. Tests keep
// spying on the stub members.
mock.module('@marquinhos/services/wordle/wordleApi', () => ({
  getWordleLeaderboard: (...args: unknown[]) =>
    (wordleStub.getWordleLeaderboard as (...a: unknown[]) => unknown)(...args),
  getWordleStats: (...args: unknown[]) =>
    (wordleStub.getWordleStats as (...a: unknown[]) => unknown)(...args),
}));

const { buildDailyLeaderboardAttachment, sendTermoStatusBroadcast } =
  await import('../src/commands/games/termoLeaderboardImage');

function fakeGuild(memberIds: string[]) {
  const members = new Map(
    memberIds.map((id) => [
      id,
      {
        displayName: `Member-${id}`,
        displayAvatarURL: () => `https://example.com/${id}.png`,
      },
    ]),
  );
  return {
    members: {
      fetch: async () => members,
    },
  };
}

function fakeClient(
  guildId: string,
  guild: ReturnType<typeof fakeGuild> | null,
) {
  const cache = new Map();
  if (guild) cache.set(guildId, guild);
  return { guilds: { cache } } as any;
}

describe('buildDailyLeaderboardAttachment', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('returns null when there are no leaderboard entries for the day', async () => {
    const getLeaderboardSpy = spyOn(
      wordleStub,
      'getWordleLeaderboard',
    ).mockResolvedValue({ data: [], groupStreak: 0 } as any);

    const result = await buildDailyLeaderboardAttachment(
      fakeClient('guild-1', fakeGuild([])),
      'guild-1',
    );

    expect(result).toBeNull();
    getLeaderboardSpy.mockRestore();
  });

  it('ranks the given word date', async () => {
    const getLeaderboardSpy = spyOn(
      wordleStub,
      'getWordleLeaderboard',
    ).mockResolvedValue({ data: [], groupStreak: 0 } as any);

    await buildDailyLeaderboardAttachment(
      fakeClient('guild-1', fakeGuild([])),
      'guild-1',
      '2026-09-23',
    );

    expect(getLeaderboardSpy).toHaveBeenCalledWith(
      'guild-1',
      'daily',
      '2026-09-23',
    );
    getLeaderboardSpy.mockRestore();
  });

  it('returns null when the guild cannot be resolved', async () => {
    const getLeaderboardSpy = spyOn(
      wordleStub,
      'getWordleLeaderboard',
    ).mockResolvedValue({
      data: [{ userId: 'u1', attempts: 3, solved: true }],
      groupStreak: 0,
    } as any);

    const result = await buildDailyLeaderboardAttachment(
      fakeClient('guild-1', null),
      'guild-1',
    );

    expect(result).toBeNull();
    getLeaderboardSpy.mockRestore();
  });

  it('returns null when the ranked player is no longer a member', async () => {
    const spy = spyOn(wordleStub, 'getWordleLeaderboard').mockResolvedValue({
      data: [{ userId: 'departed', attempts: 3, solved: true }],
      groupStreak: 0,
    } as any);
    expect(
      await buildDailyLeaderboardAttachment(
        fakeClient('guild-1', fakeGuild([])),
        'guild-1',
      ),
    ).toBeNull();
    spy.mockRestore();
  });

  it('builds a non-empty image buffer and returns the group streak', async () => {
    globalThis.fetch = (async () =>
      new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
      })) as unknown as typeof fetch;

    const getLeaderboardSpy = spyOn(
      wordleStub,
      'getWordleLeaderboard',
    ).mockResolvedValue({
      data: [
        { userId: 'u1', attempts: 3, solved: true },
        { userId: 'u2', attempts: 5, solved: true },
      ],
      groupStreak: 7,
    } as any);

    const result = await buildDailyLeaderboardAttachment(
      fakeClient('guild-1', fakeGuild(['u1', 'u2'])),
      'guild-1',
    );

    expect(result).not.toBeNull();
    expect(result!.groupStreak).toBe(7);
    expect(result!.buffer.length).toBeGreaterThan(0);
    getLeaderboardSpy.mockRestore();
  });

  it('renders selected icons for ranked community members', async () => {
    const spy = spyOn(wordleStub, 'getWordleLeaderboard')
      .mockResolvedValueOnce({
        data: [{ userId: 'u1', attempts: 3, solved: true }],
        groupStreak: 0,
      } as any)
      .mockResolvedValueOnce({
        data: [
          { userId: 'u1', attempts: 3, solved: true, showcase: ['🏆', '⭐'] },
        ],
        groupStreak: 0,
      } as any);
    const client = fakeClient('guild-1', fakeGuild(['u1']));
    const plain = await buildDailyLeaderboardAttachment(client, 'guild-1');
    const featured = await buildDailyLeaderboardAttachment(client, 'guild-1');
    expect(plain).not.toBeNull();
    expect(featured).not.toBeNull();
    expect(featured!.buffer.equals(plain!.buffer)).toBe(false);
    spy.mockRestore();
  });
});

describe('sendTermoStatusBroadcast', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  function fakeChannel() {
    return { send: mock(async () => {}) };
  }

  it('does not publish if Discord membership cannot be verified', async () => {
    const spy = spyOn(wordleStub, 'getWordleLeaderboard').mockResolvedValue({
      data: [{ userId: 'u1', attempts: 3, solved: true }],
      groupStreak: 0,
    } as any);
    const guild = fakeGuild([]);
    guild.members.fetch = async () => {
      throw new Error('Discord unavailable');
    };
    const channel = fakeChannel();
    await expect(
      sendTermoStatusBroadcast(
        fakeClient('guild-1', guild),
        'guild-1',
        channel as any,
      ),
    ).rejects.toThrow('Discord unavailable');
    expect(channel.send).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('does not send and returns false when there is nothing to show yet', async () => {
    const getLeaderboardSpy = spyOn(
      wordleStub,
      'getWordleLeaderboard',
    ).mockResolvedValue({ data: [], groupStreak: 0 } as any);

    const channel = fakeChannel();
    const sent = await sendTermoStatusBroadcast(
      fakeClient('guild-1', fakeGuild([])),
      'guild-1',
      channel as any,
    );

    expect(sent).toBe(false);
    expect(channel.send).not.toHaveBeenCalled();
    getLeaderboardSpy.mockRestore();
  });

  it('sends the leaderboard image with the play button and never reveals the word', async () => {
    globalThis.fetch = (async () =>
      new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
      })) as unknown as typeof fetch;

    const getLeaderboardSpy = spyOn(
      wordleStub,
      'getWordleLeaderboard',
    ).mockResolvedValue({
      data: [{ userId: 'u1', attempts: 3, solved: true }],
      groupStreak: 0,
    } as any);
    const getStatsSpy = spyOn(wordleStub, 'getWordleStats').mockResolvedValue({
      data: { wordDate: '2026-09-08', word: 'segredo' },
    } as any);

    const channel = fakeChannel();
    const sent = await sendTermoStatusBroadcast(
      fakeClient('guild-1', fakeGuild(['u1'])),
      'guild-1',
      channel as any,
    );

    expect(sent).toBe(true);
    expect(channel.send).toHaveBeenCalledTimes(1);
    const call = channel.send.mock.calls[0][0] as {
      embeds: { data: { title?: string; footer?: { text: string } } }[];
      files: unknown[];
      components: unknown[];
    };
    expect(call.embeds[0].data.title).toBe('Status do Termo');
    expect(call.embeds[0].data.footer?.text).toBe('08/09/2026');
    expect(call.files.length).toBe(1);
    expect(call.components.length).toBe(1);
    expect(JSON.stringify(call)).not.toContain('segredo');

    getLeaderboardSpy.mockRestore();
    getStatsSpy.mockRestore();
  });
});
