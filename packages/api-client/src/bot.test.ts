import { defineContract } from '@marquinhos/contracts/http/contract';
import { afterEach, describe, expect, it, mock } from 'bun:test';
import { z } from 'zod';
import { callContract, HttpClient, HttpError } from './bot';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function respondWith(...statuses: number[]) {
  const fetchMock = mock(async () => {
    const status = statuses.shift() ?? 200;
    return new Response(status === 200 ? '{}' : 'down', { status });
  });
  globalThis.fetch = Object.assign(fetchMock, {
    preconnect: originalFetch.preconnect,
  });
  return fetchMock;
}

describe('HttpClient retries', () => {
  // A retried POST can apply twice: a second word rotation, or a guess the
  // API already took coming back as "already guessed".
  it('does not repeat a POST on its own', async () => {
    const fetchMock = respondWith(503, 200);
    const client = new HttpClient({ baseURL: 'http://api.test', retries: 3 });

    await expect(
      client.request('/api/wordle/guess', { method: 'POST' }),
    ).rejects.toBeInstanceOf(HttpError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries a POST that opts in', async () => {
    const fetchMock = respondWith(503, 200);
    const client = new HttpClient({ baseURL: 'http://api.test', retries: 3 });

    await client.request('/api/ai-chat/research', {
      method: 'POST',
      retries: 1,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries a GET', async () => {
    const fetchMock = respondWith(503, 200);
    const client = new HttpClient({ baseURL: 'http://api.test', retries: 3 });

    await client.request('/api/wordle/stats/g1', { method: 'GET' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('HttpClient HeadersInit merging', () => {
  it('preserves Headers instances and tuple arrays in request, post, and callContract', async () => {
    const capturedHeaders: Headers[] = [];
    const fetchMock = mock(
      async (_input: string | URL | Request, init?: RequestInit) => {
        capturedHeaders.push(new Headers(init?.headers));
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      },
    );
    globalThis.fetch = Object.assign(fetchMock, {
      preconnect: originalFetch.preconnect,
    });

    const client = new HttpClient({
      baseURL: 'http://api.test',
      headers: { 'X-Default': 'yes' },
    });

    await client.request('/ping', {
      headers: new Headers({ Authorization: 'Bearer tok1' }),
    });
    await client.post(
      '/items',
      { name: 'a' },
      { headers: [['Authorization', 'Bearer tok2']] },
    );

    const postContract = defineContract({
      method: 'POST',
      path: '/api/items',
      body: z.object({ name: z.string() }),
      response: z.object({ ok: z.boolean() }),
    });
    await callContract(
      client,
      postContract,
      { body: { name: 'b' } },
      { headers: new Headers({ Authorization: 'Bearer tok3' }) },
    );

    expect(capturedHeaders).toHaveLength(3);
    expect(capturedHeaders[0]!.get('authorization')).toBe('Bearer tok1');
    expect(capturedHeaders[0]!.get('x-default')).toBe('yes');
    expect(capturedHeaders[1]!.get('authorization')).toBe('Bearer tok2');
    expect(capturedHeaders[1]!.get('content-type')).toBe('application/json');
    expect(capturedHeaders[2]!.get('authorization')).toBe('Bearer tok3');
    expect(capturedHeaders[2]!.get('content-type')).toBe('application/json');
  });
});

describe('HttpClient timeout, AbortSignal, stream cleanup, and body retry', () => {
  it('respects timeout: 0 instead of falling back to 15000', async () => {
    let sawAborted = false;
    const fetchMock = mock(
      (_input: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            sawAborted = true;
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );
    globalThis.fetch = Object.assign(fetchMock, {
      preconnect: originalFetch.preconnect,
    });

    const client = new HttpClient({
      baseURL: 'http://api.test',
      timeout: 0,
      retries: 0,
    });
    await expect(client.get('/slow')).rejects.toBeInstanceOf(HttpError);
    expect(sawAborted).toBe(true);
  });

  it('does not retry when the caller AbortSignal aborts', async () => {
    const controller = new AbortController();
    const fetchMock = mock(async () => {
      controller.abort();
      throw new DOMException('Caller aborted', 'AbortError');
    });
    globalThis.fetch = Object.assign(fetchMock, {
      preconnect: originalFetch.preconnect,
    });

    const client = new HttpClient({ baseURL: 'http://api.test', retries: 3 });
    await expect(
      client.get('/abort-me', { signal: controller.signal }),
    ).rejects.toBeInstanceOf(HttpError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('cancels 5xx response bodies before retrying', async () => {
    let cancelled = 0;
    const fetchMock = mock(async () => {
      if (cancelled === 0) {
        const res = new Response('down', { status: 503 });
        const origCancel = res.body!.cancel.bind(res.body);
        res.body!.cancel = () => {
          cancelled += 1;
          return origCancel();
        };
        return res;
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    globalThis.fetch = Object.assign(fetchMock, {
      preconnect: originalFetch.preconnect,
    });

    const client = new HttpClient({
      baseURL: 'http://api.test',
      retries: 1,
    });
    const res = await client.get('/flaky');
    expect(res).toEqual({ ok: true });
    expect(cancelled).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries idempotent requests when body read times out', async () => {
    let attempts = 0;
    const fetchMock = mock(async () => {
      attempts += 1;
      if (attempts === 1) {
        const stallingStream = new ReadableStream({
          start() {
            // Never close so response.text() times out.
          },
        });
        return new Response(stallingStream, { status: 200 });
      }
      return new Response('recovered', { status: 200 });
    });
    globalThis.fetch = Object.assign(fetchMock, {
      preconnect: originalFetch.preconnect,
    });

    const client = new HttpClient({
      baseURL: 'http://api.test',
      timeout: 15,
      retries: 1,
    });
    expect(await client.get('/stalled-body')).toBe('recovered');
    expect(attempts).toBe(2);
  });
});
