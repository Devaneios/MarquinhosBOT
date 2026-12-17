import {
  contractUrl,
  type ContractRequest,
  type ContractRequestParts,
  type ContractResponse,
  type EndpointContract,
} from '@marquinhos/contracts/http/contract';
import { mergeHeaders } from './headers';

export interface HttpClientOptions {
  baseURL?: string;
  headers?: Record<string, string>;
  timeout?: number;
  retries?: number;
  onRetry?: (message: string) => void;
}

export interface RequestConfig extends RequestInit {
  timeout?: number;
  retries?: number;
  url?: string;
}

export class HttpError extends Error {
  public response?: { status?: number; data?: unknown };
  public config?: { url?: string };

  constructor(
    message: string,
    options?: {
      response?: { status?: number; data?: unknown };
      config?: { url?: string };
    },
  ) {
    super(message);
    this.name = 'HttpError';
    this.response = options?.response;
    this.config = options?.config;
  }
}

// A repeated POST or PATCH can apply twice (a second word rotation, a guess
// the API already took coming back as "already guessed"), so only these
// methods are retried unless a request opts in with `retries`.
const IDEMPOTENT_METHODS: ReadonlySet<string> = new Set([
  'GET',
  'HEAD',
  'OPTIONS',
  'PUT',
  'DELETE',
]);

function isIdempotent(method: string | undefined): boolean {
  return IDEMPOTENT_METHODS.has((method ?? 'GET').toUpperCase());
}

class BodyReadTimeoutError extends Error {
  constructor(ms: number) {
    super(`Body read timed out after ${ms}ms`);
    this.name = 'BodyReadTimeoutError';
  }
}

export class HttpClient {
  private baseURL: string;
  private defaultHeaders: Record<string, string>;
  private defaultTimeout: number;
  private defaultRetries: number;
  private onRetry?: (message: string) => void;

  private requestInterceptors: Array<
    (config: RequestConfig) => RequestConfig | Promise<RequestConfig>
  > = [];
  private responseInterceptors: Array<{
    onFulfilled?: (response: Response) => Response | Promise<Response>;
    onRejected?: (error: unknown) => unknown;
  }> = [];

  constructor(options: HttpClientOptions = {}) {
    this.baseURL = options.baseURL || '';
    this.defaultHeaders = options.headers || {};
    this.defaultTimeout =
      typeof options.timeout === 'number' ? options.timeout : 15000;
    this.onRetry = options.onRetry;
    this.defaultRetries =
      typeof options.retries === 'number' ? options.retries : 3;
  }

  public interceptors = {
    request: {
      use: (
        interceptor: (
          config: RequestConfig,
        ) => RequestConfig | Promise<RequestConfig>,
      ) => {
        this.requestInterceptors.push(interceptor);
      },
    },
    response: {
      use: (
        onFulfilled?: (response: Response) => Response | Promise<Response>,
        onRejected?: (error: unknown) => unknown,
      ) => {
        this.responseInterceptors.push({ onFulfilled, onRejected });
      },
    },
  };

  private async applyRequestInterceptors(
    config: RequestConfig,
  ): Promise<RequestConfig> {
    let finalConfig = { ...config };
    for (const interceptor of this.requestInterceptors) {
      finalConfig = await interceptor(finalConfig);
    }
    return finalConfig;
  }

  private async applyResponseInterceptors(
    response: Response,
  ): Promise<Response> {
    let finalResponse = response;
    for (const interceptor of this.responseInterceptors) {
      if (interceptor.onFulfilled) {
        finalResponse = await interceptor.onFulfilled(finalResponse);
      }
    }
    return finalResponse;
  }

  private async applyResponseErrorInterceptors(error: unknown): Promise<never> {
    let finalError = error;
    for (const interceptor of this.responseInterceptors) {
      if (interceptor.onRejected) {
        try {
          await interceptor.onRejected(finalError);
        } catch (e) {
          finalError = e;
        }
      }
    }
    throw finalError;
  }

  /** Races a promise against a timeout. Rejects with BodyReadTimeoutError if the timeout fires first. */
  private withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    return Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new BodyReadTimeoutError(ms)), ms);
      }),
    ]).finally(() => clearTimeout(timer));
  }

  private exponentialBackoff(attempt: number): Promise<void> {
    const delay = Math.min(Math.pow(2, attempt) * 1000, 10000); // Max delay of 10s
    return new Promise((resolve) => setTimeout(resolve, delay));
  }

  private async executeWithRetry(
    url: string,
    config: RequestConfig,
    attempt: number = 0,
  ): Promise<unknown> {
    const callerSignal = config.signal;
    if (callerSignal?.aborted) {
      throw new HttpError('Request aborted', { config: { url } });
    }

    const timeout = config.timeout ?? this.defaultTimeout;
    const retries =
      config.retries ?? (isIdempotent(config.method) ? this.defaultRetries : 0);
    const abortController = new AbortController();
    const onCallerAbort = () => abortController.abort(callerSignal?.reason);
    callerSignal?.addEventListener('abort', onCallerAbort, { once: true });
    const timeoutId = setTimeout(() => abortController.abort(), timeout);

    const fetchConfig: RequestInit = {
      ...config,
      signal: abortController.signal,
    };

    try {
      const rawResponse = await fetch(url, fetchConfig);
      clearTimeout(timeoutId);

      // Retry on 5xx server errors before buffering body; cancel stream first so connections return cleanly.
      if (rawResponse.status >= 500 && attempt < retries) {
        await rawResponse.body?.cancel().catch(() => {});
        this.onRetry?.(
          `Received ${rawResponse.status} from ${url}. Retrying... (${attempt + 1}/${retries})`,
        );
        await this.exponentialBackoff(attempt);
        return this.executeWithRetry(url, config, attempt + 1);
      }

      const response = await this.applyResponseInterceptors(rawResponse);

      // Check if response is not ok
      if (!response.ok) {
        const errorText = await this.withTimeout(response.text(), timeout);
        let errorData: unknown = errorText;
        try {
          errorData = JSON.parse(errorText);
        } catch {
          // keep as string
        }
        throw new HttpError(
          `HTTP error! status: ${response.status}, message: ${errorText}`,
          {
            response: { status: response.status, data: errorData },
            config: { url },
          },
        );
      }

      if (response.status === 204) {
        return undefined;
      }

      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        return await this.withTimeout(response.json(), timeout);
      }
      return await this.withTimeout(response.text(), timeout);
    } catch (error: unknown) {
      clearTimeout(timeoutId);

      // Caller-initiated aborts must never trigger retries.
      const callerAborted = Boolean(callerSignal?.aborted);
      const isRetryable =
        !callerAborted &&
        (error instanceof TypeError || // Network errors often throw TypeError in fetch
          error instanceof BodyReadTimeoutError ||
          (error instanceof Error && error.name === 'AbortError'));

      if (isRetryable && attempt < retries) {
        this.onRetry?.(
          `Network error or timeout on ${url}. Retrying... (${attempt + 1}/${retries})`,
        );
        await this.exponentialBackoff(attempt);
        return this.executeWithRetry(url, config, attempt + 1);
      }

      if (error instanceof HttpError) {
        error.config ??= { url };
        throw error;
      }

      if (error instanceof Error) {
        throw new HttpError(error.message, { config: { url } });
      }

      throw error;
    } finally {
      callerSignal?.removeEventListener('abort', onCallerAbort);
    }
  }

  public async request(
    endpoint: string,
    options: RequestConfig = {},
  ): Promise<unknown> {
    const url = endpoint.startsWith('http')
      ? endpoint
      : `${this.baseURL}${endpoint}`;

    let config: RequestConfig = {
      ...options,
      headers: mergeHeaders(this.defaultHeaders, options.headers),
      url,
    };

    config = await this.applyRequestInterceptors(config);

    try {
      return await this.executeWithRetry(config.url || url, config);
    } catch (error) {
      return this.applyResponseErrorInterceptors(error);
    }
  }

  public async get(
    endpoint: string,
    options?: Omit<RequestConfig, 'method'>,
  ): Promise<unknown> {
    return this.request(endpoint, { ...options, method: 'GET' });
  }

  public async post(
    endpoint: string,
    data?: unknown,
    options?: Omit<RequestConfig, 'method' | 'body'>,
  ): Promise<unknown> {
    const hasBody = data !== undefined;
    return this.request(endpoint, {
      ...options,
      method: 'POST',
      body: hasBody ? JSON.stringify(data) : undefined,
      headers: hasBody
        ? mergeHeaders({ 'Content-Type': 'application/json' }, options?.headers)
        : options?.headers,
    });
  }

  public async put(
    endpoint: string,
    data?: unknown,
    options?: Omit<RequestConfig, 'method' | 'body'>,
  ): Promise<unknown> {
    const hasBody = data !== undefined;
    return this.request(endpoint, {
      ...options,
      method: 'PUT',
      body: hasBody ? JSON.stringify(data) : undefined,
      headers: hasBody
        ? mergeHeaders({ 'Content-Type': 'application/json' }, options?.headers)
        : options?.headers,
    });
  }

  public async delete(
    endpoint: string,
    options?: Omit<RequestConfig, 'method'>,
  ): Promise<unknown> {
    return this.request(endpoint, { ...options, method: 'DELETE' });
  }
}

/**
 * Send a contract request with the bot client's configured base URL and credentials.
 * The contract controls the method, path, and response parser. The client can retry
 * transient failures for idempotent methods. Enable write retries only when the
 * caller can safely replay the same operation.
 *
 * @throws {@link HttpError} if the HTTP request fails after its retry budget.
 * @throws If a path parameter is missing or the returned payload violates the response schema.
 *
 * @example
 * `await callContract(http, wordle.getUserSession, { params: { userId, guildId } })`
 */
export function callContract<C extends EndpointContract>(
  http: HttpClient,
  contract: C,
  request: ContractRequest<C>,
  options?: Omit<RequestConfig, 'method' | 'body'>,
): Promise<ContractResponse<C>>;
export async function callContract(
  http: HttpClient,
  contract: EndpointContract,
  request: ContractRequestParts,
  options?: Omit<RequestConfig, 'method' | 'body'>,
): Promise<unknown> {
  const url = contractUrl(contract, request.params, request.query);
  const hasBody = request.body !== undefined;
  const raw = await http.request(url, {
    ...options,
    method: contract.method,
    body: hasBody ? JSON.stringify(request.body) : undefined,
    headers: hasBody
      ? mergeHeaders({ 'Content-Type': 'application/json' }, options?.headers)
      : options?.headers,
  });
  return contract.response.parse(raw);
}
