import { HttpClient, HttpError } from '@marquinhos/api-client/bot';
import { env } from '@marquinhos/config/environment';
import { reportError } from '@marquinhos/utils/errorHandling';
import { logger } from '@marquinhos/utils/logger';

// Statuses the API answers for ordinary refusals (an invalid or repeated
// guess, something not found): the caller shows them to the user, and
// reporting them would flood the admin's error DMs and history.
const EXPECTED_REFUSAL_STATUSES: ReadonlySet<number> = new Set([
  400, 404, 409, 422,
]);

/**
 * Retry budget for write requests a caller has judged safe to replay.
 * Non-idempotent methods are not retried unless a call opts in with this.
 */
export const API_RETRIES = 3;

function extractErrorMessage(data: unknown, fallback: string): unknown {
  if (
    data &&
    typeof data === 'object' &&
    'message' in data &&
    typeof data.message === 'string'
  ) {
    return data.message;
  }
  return data ?? fallback;
}

/**
 * Response interceptor installed on every bot API client. Expected refusals
 * (see `EXPECTED_REFUSAL_STATUSES`) are logged at info and rethrown without
 * reporting; anything else is reported to the admin error history and
 * rethrown. Non-`HttpError` failures are always reported.
 *
 * @throws The original error, unchanged.
 */
export function handleApiResponseError(error: unknown): never {
  if (error instanceof HttpError) {
    const errorMsg = extractErrorMessage(error.response?.data, error.message);
    const status = error.response?.status;
    if (status !== undefined && EXPECTED_REFUSAL_STATUSES.has(status)) {
      logger.info(`API refused ${error.config?.url} (${status}): ${errorMsg}`);
      throw error;
    }
    logger.error(`API Error on ${error.config?.url}: ${errorMsg}`);
    reportError(error, {
      origin: `API:${error.config?.url ?? 'unknown'}`,
      logLevel: 'warn',
    });
    throw error;
  }
  logger.error(`API Error: ${String(error)}`);
  reportError(error, { origin: 'API:unknown', logLevel: 'warn' });
  throw error;
}

let client: HttpClient | undefined;

/**
 * The bot's configured Marquinhos API client: base URL from the environment,
 * a bearer `MARQUINHOS_API_KEY` header on every request, a 15s default
 * timeout, and the error-severity policy from `handleApiResponseError`.
 *
 * Constructed lazily on first use and shared by every accessor module, so
 * reading the environment at first call is safe. Per-call options (timeouts,
 * retry opt-ins) belong to the calling feature's accessor, not here.
 */
export function apiClient(): HttpClient {
  if (!client) {
    client = new HttpClient({
      baseURL: env.MARQUINHOS_API_URL,
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: 15000,
      retries: API_RETRIES,
      onRetry: (message) => logger.warn(message),
    });

    client.interceptors.request.use((config) => {
      const headers = new Headers(config.headers);
      headers.set('Authorization', `Bearer ${env.MARQUINHOS_API_KEY}`);
      config.headers = headers;
      return config;
    });

    client.interceptors.response.use(
      (response) => response,
      handleApiResponseError,
    );
  }
  return client;
}
