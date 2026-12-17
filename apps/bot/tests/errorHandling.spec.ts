import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test';
import type { Client } from 'discord.js';
import {
  _resetErrorHandlingForTests,
  flushPendingErrors,
  reportError,
  safeExecute,
  setDiscordClient,
} from '../src/utils/errorHandling';
import {
  _resetErrorHistoryForTests,
  getRecentErrors,
} from '../src/utils/errorHistory';

describe('safeExecute', () => {
  it('returns a function', () => {
    const wrapped = safeExecute(() => {});
    expect(typeof wrapped).toBe('function');
  });

  it('does not rethrow when the wrapped function throws synchronously', () => {
    const wrapped = safeExecute(() => {
      throw new Error('sync boom');
    });
    expect(() => wrapped()).not.toThrow();
  });

  it('does not throw when the wrapped function resolves normally', () => {
    const wrapped = safeExecute(() => Promise.resolve(42));
    expect(() => wrapped()).not.toThrow();
  });

  it('does not throw synchronously when the wrapped function returns a rejected promise', () => {
    const wrapped = safeExecute(() => Promise.reject(new Error('async boom')));
    expect(() => wrapped()).not.toThrow();
  });

  it('the returned wrapper is invoked with no arguments', () => {
    let callArgs: unknown[] | undefined;
    const wrapped = safeExecute((...args: unknown[]) => {
      callArgs = args;
    });
    wrapped();
    expect(callArgs).toEqual([]);
  });
});

function fakeClient(sendImpl: () => Promise<unknown>) {
  const send = mock(sendImpl);
  const fetchUser = mock(async () => ({ send }));
  const client = { users: { fetch: fetchUser } } as unknown as Client;
  return { client, fetchUser, send };
}

describe('reportError', () => {
  beforeEach(() => {
    _resetErrorHistoryForTests();
    _resetErrorHandlingForTests();
  });

  afterEach(() => {
    _resetErrorHandlingForTests();
  });

  it('records the error into error history', () => {
    reportError(new Error('boom'), { origin: 'test-origin', logLevel: 'warn' });

    const recent = getRecentErrors();
    expect(recent).toHaveLength(1);
    expect(recent[0]?.origin).toBe('test-origin');
    expect(recent[0]?.logLevel).toBe('warn');
    expect(recent[0]?.message).toBe('boom');
  });

  it('defaults to error level when none is given', () => {
    reportError(new Error('boom'), { origin: 'test-origin' });
    expect(getRecentErrors()[0]?.logLevel).toBe('error');
  });

  it('does not throw when no Discord client has been set yet', async () => {
    reportError(new Error('boom'), { origin: 'test-origin' });
    await expect(flushPendingErrors()).resolves.toBeUndefined();
  });

  it('sends a queued batch via DM once flushed', async () => {
    const { client, fetchUser, send } = fakeClient(async () => undefined);
    setDiscordClient(client);

    reportError(new Error('boom'), {
      origin: 'test-origin',
      logLevel: 'error',
    });
    await flushPendingErrors();

    expect(fetchUser).toHaveBeenCalledWith('test-dm-user-id');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('keeps the batch queued for retry when the DM send fails', async () => {
    const { client, send } = fakeClient(async () => {
      throw new Error('DMs closed');
    });
    setDiscordClient(client);

    reportError(new Error('boom'), {
      origin: 'test-origin',
      logLevel: 'error',
    });
    await flushPendingErrors();
    await flushPendingErrors();

    expect(send).toHaveBeenCalledTimes(2);
  });

  it('clears the queue once a retry succeeds', async () => {
    let shouldFail = true;
    const { client, send } = fakeClient(async () => {
      if (shouldFail) {
        shouldFail = false;
        throw new Error('DMs closed');
      }
      return undefined;
    });
    setDiscordClient(client);

    reportError(new Error('boom'), {
      origin: 'test-origin',
      logLevel: 'error',
    });
    await flushPendingErrors();
    await flushPendingErrors();
    await flushPendingErrors();

    expect(send).toHaveBeenCalledTimes(2);
  });

  // Discord rejects a message with more than 10 embeds or 6000 characters
  // across them, and a rejected batch would be retried forever.
  function sentEmbeds(send: ReturnType<typeof fakeClient>['send']) {
    const [message] = send.mock.calls.at(-1) as unknown as [
      {
        embeds: {
          title: string;
          description: string;
          fields: { name: string; value: string }[];
        }[];
      },
    ];
    return message.embeds;
  }

  function embedChars(embeds: ReturnType<typeof sentEmbeds>): number {
    return embeds.reduce(
      (total, embed) =>
        total +
        embed.title.length +
        embed.description.length +
        embed.fields.reduce(
          (sum, f) => sum + f.name.length + f.value.length,
          0,
        ),
      0,
    );
  }

  it('sends at most 10 embeds and summarizes the rest', async () => {
    const { client, send } = fakeClient(async () => undefined);
    setDiscordClient(client);

    for (let i = 0; i < 15; i++) {
      reportError(new Error(`boom ${i}`), { origin: 'test-origin' });
    }
    await flushPendingErrors();

    const embeds = sentEmbeds(send);
    expect(embeds.length).toBeLessThanOrEqual(10);
    expect(embeds.at(-1)?.title).toContain('more');
  });

  it('keeps a batch of long errors within 6000 characters', async () => {
    const { client, send } = fakeClient(async () => undefined);
    setDiscordClient(client);

    for (let i = 0; i < 10; i++) {
      const error = new Error('x'.repeat(300));
      error.stack = 'y'.repeat(2000);
      reportError(error, { origin: 'test-origin' });
    }
    await flushPendingErrors();

    expect(embedChars(sentEmbeds(send))).toBeLessThanOrEqual(6000);
  });

  it('keeps errors reported while a batch is being sent', async () => {
    const { client, send } = fakeClient(async () => {
      if (send.mock.calls.length === 1) {
        reportError(new Error('during send'), { origin: 'test-origin' });
      }
      return undefined;
    });
    setDiscordClient(client);

    reportError(new Error('first'), { origin: 'test-origin' });
    await flushPendingErrors();
    await flushPendingErrors();

    expect(send).toHaveBeenCalledTimes(2);
    expect(sentEmbeds(send)[0]?.title).toBe('during send');
  });

  it('keeps only the newest 100 errors while DMs cannot be delivered', async () => {
    for (let i = 0; i < 150; i++) {
      reportError(new Error(`boom ${i}`), { origin: 'test-origin' });
    }
    const { client, send } = fakeClient(async () => undefined);
    setDiscordClient(client);
    await flushPendingErrors();

    const embeds = sentEmbeds(send);
    expect(embeds[0]?.title).toBe('boom 50');
    expect(embeds.at(-1)?.title).toBe(
      `... and ${100 - (embeds.length - 1)} more errors`,
    );
  });

  it('coalesces concurrent flushPendingErrors calls and normalizes empty fields', async () => {
    let releaseSend!: () => void;
    let markSendStarted!: () => void;
    const sendStarted = new Promise<void>((resolve) => {
      markSendStarted = resolve;
    });
    const { client, send } = fakeClient(() => {
      markSendStarted();
      return new Promise<void>((resolve) => {
        releaseSend = resolve;
      });
    });
    setDiscordClient(client);

    reportError(new Error(''), { origin: '' });
    const first = flushPendingErrors();
    const second = flushPendingErrors();
    expect(first).toBe(second);

    await sendStarted;
    releaseSend();
    await Promise.all([first, second]);

    expect(send).toHaveBeenCalledTimes(1);
    const embed = sentEmbeds(send)[0];
    expect(embed?.title).toBe('Unknown error');
    expect(embed?.fields?.find((f) => f.name === 'Origin')?.value).toBe(
      'Unknown',
    );
  });

  it('reschedules queued errors if a scheduled flush fires while a slow send is in flight', async () => {
    const scheduled: (() => void)[] = [];
    const setTimeoutSpy = spyOn(globalThis, 'setTimeout').mockImplementation(((
      handler: (...args: unknown[]) => void,
    ) => {
      scheduled.push(() => handler());
      return scheduled.length as unknown as ReturnType<typeof setTimeout>;
    }) as typeof setTimeout);
    const clearTimeoutSpy = spyOn(
      globalThis,
      'clearTimeout',
    ).mockImplementation(() => {});

    try {
      let releaseFirstSend!: () => void;
      let markFirstSendStarted!: () => void;
      const firstSendStarted = new Promise<void>((resolve) => {
        markFirstSendStarted = resolve;
      });
      let calls = 0;
      const { client, send } = fakeClient(() => {
        calls++;
        if (calls === 1) {
          markFirstSendStarted();
          return new Promise<void>((resolve) => {
            releaseFirstSend = resolve;
          });
        }
        return Promise.resolve();
      });
      setDiscordClient(client);

      reportError(new Error('first'), { origin: 'test-origin' });
      expect(scheduled).toHaveLength(1);

      // Initial timer fires and starts slow DM send #1.
      scheduled.shift()!();
      await firstSendStarted;

      // New error arrives mid-send and its follow-up timer fires before send #1 finishes.
      reportError(new Error('during slow send'), { origin: 'test-origin' });
      expect(scheduled).toHaveLength(1);
      scheduled.shift()!();
      expect(send).toHaveBeenCalledTimes(1);

      // Send #1 finishes; finally must reschedule a flush for 'during slow send'.
      releaseFirstSend();
      await flushPendingErrors();
      await Promise.resolve();

      expect(scheduled).toHaveLength(1);
      scheduled.shift()!();
      await flushPendingErrors();

      expect(send).toHaveBeenCalledTimes(2);
      expect(sentEmbeds(send)[0]?.title).toBe('during slow send');
    } finally {
      _resetErrorHandlingForTests();
      setTimeoutSpy.mockRestore();
      clearTimeoutSpy.mockRestore();
    }
  });
});
