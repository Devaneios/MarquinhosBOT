import { HttpError } from '@marquinhos/api-client/bot';
import { beforeEach, describe, expect, it, type Mock, spyOn } from 'bun:test';
import { handleApiResponseError } from '../src/services/marquinhosApiClient';
import * as errorHandling from '../src/utils/errorHandling';

describe('handleApiResponseError', () => {
  let reportErrorSpy: Mock<typeof errorHandling.reportError>;

  beforeEach(() => {
    reportErrorSpy = spyOn(errorHandling, 'reportError').mockImplementation(
      () => {},
    );
  });

  it('rethrows the original error', () => {
    const error = new HttpError('network down', {
      config: { url: '/api/gamification/xp' },
    });

    expect(() => handleApiResponseError(error)).toThrow('network down');
  });

  it('reports the error with an origin tagged by the request URL', () => {
    const error = new HttpError('network down', {
      config: { url: '/api/gamification/xp' },
    });

    try {
      handleApiResponseError(error);
    } catch {
      // expected — assertions are on the reportError call below
    }

    expect(reportErrorSpy).toHaveBeenCalledWith(error, {
      origin: 'API:/api/gamification/xp',
      logLevel: 'warn',
    });
  });

  it('does not report a refusal the caller expects, such as an invalid guess', () => {
    const error = new HttpError('Request failed with status 400', {
      response: {
        status: 400,
        data: { message: 'Você já tentou essa palavra' },
      },
      config: { url: '/api/wordle/guess' },
    });

    expect(() => handleApiResponseError(error)).toThrow();
    expect(reportErrorSpy).not.toHaveBeenCalled();
  });

  it('reports a server error', () => {
    const error = new HttpError('Request failed with status 500', {
      response: { status: 500 },
      config: { url: '/api/wordle/guess' },
    });

    expect(() => handleApiResponseError(error)).toThrow();
    expect(reportErrorSpy).toHaveBeenCalledTimes(1);
  });

  it('falls back to "unknown" origin when the request URL is missing', () => {
    const error = new HttpError('mystery failure');

    try {
      handleApiResponseError(error);
    } catch {
      // expected
    }

    expect(reportErrorSpy).toHaveBeenCalledWith(error, {
      origin: 'API:unknown',
      logLevel: 'warn',
    });
  });

  it('reports and rethrows non-HttpError values without a config-derived origin', () => {
    const error = new Error('mystery failure');

    try {
      handleApiResponseError(error);
    } catch {
      // expected
    }

    expect(reportErrorSpy).toHaveBeenCalledWith(error, {
      origin: 'API:unknown',
      logLevel: 'warn',
    });
  });
});
