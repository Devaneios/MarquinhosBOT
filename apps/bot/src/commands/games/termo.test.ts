import { describe, expect, it, mock } from 'bun:test';
import type { AutocompleteInteraction } from 'discord.js';

process.env.MARQUINHOS_TOKEN = 'test-token';
process.env.MARQUINHOS_CLIENT_ID = 'test-client';

const writes: unknown[][] = [];
const visits: unknown[][] = [];
const apiStub = {
  getWordleConfig: async () => ({ data: { channelId: 'channel-1' } }),
  recordWordlePresence: async (...args: unknown[]) => {
    visits.push(args);
  },
  getWordleStats: async () => ({
    data: { wordDate: '2026-10-29', wordLength: 5 },
  }),
  getUserWordleSession: async () => ({ data: null }),
  writeWordleDraft: async (...args: unknown[]) => {
    writes.push(args.slice(0, 3));
    return { data: { status: 'saved' } };
  },
  validateWordleGuess: async () => ({ data: { valid: true } }),
  getWordleAnnouncementDeliveries: async () => ({ data: [] as unknown[] }),
  submitWordleGuess: async () => ({ data: {} }),
  claimWordleAnnouncementDelivery: async () => ({ data: null }),
  completeWordleAnnouncementDelivery: async () => ({ data: {} }),
  releaseWordleAnnouncementDelivery: async () => ({ data: {} }),
};

// Module mocks snapshot their exports at import time, so the mocked module
// exports stable wrappers that look the stub up on every call. Tests keep
// swapping stub members mid-test.
const delegate =
  <K extends keyof typeof apiStub>(name: K) =>
  (...args: unknown[]) =>
    (apiStub[name] as (...a: unknown[]) => unknown)(...args);

mock.module('@marquinhos/services/wordle/wordleApi', () => ({
  getWordleConfig: delegate('getWordleConfig'),
  recordWordlePresence: delegate('recordWordlePresence'),
  getWordleStats: delegate('getWordleStats'),
  getUserWordleSession: delegate('getUserWordleSession'),
  validateWordleGuess: delegate('validateWordleGuess'),
  getWordleAnnouncementDeliveries: delegate('getWordleAnnouncementDeliveries'),
  submitWordleGuess: delegate('submitWordleGuess'),
  claimWordleAnnouncementDelivery: delegate('claimWordleAnnouncementDelivery'),
  completeWordleAnnouncementDelivery: delegate(
    'completeWordleAnnouncementDelivery',
  ),
  releaseWordleAnnouncementDelivery: delegate(
    'releaseWordleAnnouncementDelivery',
  ),
}));
mock.module('@marquinhos/services/wordle/wordleDrafts', () => ({
  writeWordleDraft: delegate('writeWordleDraft'),
}));
mock.module('@marquinhos/config/developmentScope', () => ({
  isDevelopmentChannelAllowed: () => true,
}));

const { TermoCommand } = await import('./termo');

describe('Termo command', () => {
  it('records participation when opened without a guess', async () => {
    visits.length = 0;
    const command = Object.create(TermoCommand.prototype) as InstanceType<
      typeof TermoCommand
    >;
    const interaction = {
      guildId: 'guild-1',
      channelId: 'channel-1',
      user: { id: 'user-1' },
      guild: { channels: { fetch: async () => ({ isTextBased: () => true }) } },
      deferReply: async () => undefined,
      editReply: async () => undefined,
      options: { getString: () => null },
    };
    await command.chatInputRun(interaction as never);
    expect(visits).toEqual([['user-1', 'guild-1']]);
  });
  it('still shows the session when presence cannot be recorded', async () => {
    const record = apiStub.recordWordlePresence;
    apiStub.recordWordlePresence = async () => {
      throw new Error('api down');
    };
    const replies: unknown[] = [];
    const command = Object.create(TermoCommand.prototype) as InstanceType<
      typeof TermoCommand
    >;
    try {
      await command.chatInputRun({
        guildId: 'guild-1',
        channelId: 'channel-1',
        user: { id: 'user-1' },
        guild: {
          channels: { fetch: async () => ({ isTextBased: () => true }) },
        },
        deferReply: async () => undefined,
        editReply: async (reply: unknown) => {
          replies.push(reply);
        },
        options: { getString: () => null },
      } as never);
    } finally {
      apiStub.recordWordlePresence = record;
    }
    expect(replies).toEqual([
      { content: '❌ Você ainda não tentou nenhuma vez.' },
    ]);
  });
});

describe('Termo draft autocomplete', () => {
  it('stores the input delivered by autocomplete, including short and cleared values', async () => {
    writes.length = 0;
    const responses: unknown[][] = [];
    const command = Object.create(TermoCommand.prototype) as {
      autocompleteRun: (
        interaction: AutocompleteInteraction,
      ) => Promise<unknown>;
    };
    const interaction = (focused: string) =>
      ({
        guildId: 'guild-1',
        user: { id: 'user-1' },
        options: { getFocused: () => focused },
        respond: async (choices: unknown[]) => {
          responses.push(choices);
        },
      }) as unknown as AutocompleteInteraction;

    await command.autocompleteRun(interaction('te'));
    await command.autocompleteRun(interaction(''));

    expect(writes).toEqual([
      [
        'user-1',
        'guild-1',
        {
          date: '2026-10-29',
          rowIndex: 0,
          cells: ['t', 'e', '', '', ''],
          activeIndex: 2,
        },
      ],
      [
        'user-1',
        'guild-1',
        {
          date: '2026-10-29',
          rowIndex: 0,
          cells: ['', '', '', '', ''],
          activeIndex: 0,
        },
      ],
    ]);
    expect(responses).toEqual([[], []]);
  });

  it('does not turn an oversized entry into a winning prefix', async () => {
    writes.length = 0;
    const command = Object.create(TermoCommand.prototype) as {
      autocompleteRun: (
        interaction: AutocompleteInteraction,
      ) => Promise<unknown>;
    };
    const interaction = {
      guildId: 'guild-1',
      user: { id: 'user-1' },
      options: { getFocused: () => 'termos' },
      respond: async () => undefined,
    } as unknown as AutocompleteInteraction;

    await command.autocompleteRun(interaction);

    expect(writes[0]?.[2]).toMatchObject({
      cells: ['t', 'e', 'r', 'm', ''],
    });
  });

  it('keeps the newest delivered autocomplete edit when older reads finish later', async () => {
    writes.length = 0;
    const originalGetWordleStats = apiStub.getWordleStats;
    let releaseOlderRead:
      | ((value: { data: { wordDate: string; wordLength: number } }) => void)
      | undefined;
    let readCount = 0;
    apiStub.getWordleStats = () => {
      readCount += 1;
      if (readCount === 1)
        return new Promise((resolve) => {
          releaseOlderRead = resolve;
        });
      return Promise.resolve({
        data: { wordDate: '2026-10-29', wordLength: 5 },
      });
    };
    const command = Object.create(TermoCommand.prototype) as {
      autocompleteRun: (
        interaction: AutocompleteInteraction,
      ) => Promise<unknown>;
    };
    const interaction = (focused: string) =>
      ({
        guildId: 'guild-1',
        user: { id: 'user-1' },
        options: { getFocused: () => focused },
        respond: async () => undefined,
      }) as unknown as AutocompleteInteraction;

    try {
      const older = command.autocompleteRun(interaction('termo'));
      const newer = command.autocompleteRun(interaction(''));
      await newer;
      releaseOlderRead?.({
        data: { wordDate: '2026-10-29', wordLength: 5 },
      });
      await older;

      expect(writes).toEqual([
        [
          'user-1',
          'guild-1',
          {
            date: '2026-10-29',
            rowIndex: 0,
            cells: ['', '', '', '', ''],
            activeIndex: 0,
          },
        ],
      ]);
    } finally {
      apiStub.getWordleStats = originalGetWordleStats;
    }
  });
});
