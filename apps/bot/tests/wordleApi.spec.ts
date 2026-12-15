import { HttpClient } from '@marquinhos/api-client/bot';
import { describe, expect, it, spyOn } from 'bun:test';
import {
  getWordleLeaderboard,
  validateWordleGuess,
} from '../src/services/wordle/wordleApi';

describe('wordle api.getWordleLeaderboard', () => {
  it('asks for a given day when the daily ranking has a date', async () => {
    const requestSpy = spyOn(HttpClient.prototype, 'request').mockResolvedValue(
      { data: [], groupStreak: 0 },
    );

    await getWordleLeaderboard('g1', 'daily', '2026-09-23');

    expect(String(requestSpy.mock.calls[0]![0])).toContain('date=2026-09-23');
    requestSpy.mockRestore();
  });
});

describe('wordle api.validateWordleGuess', () => {
  // Autocomplete has to answer within Discord's 3 seconds.
  it('gives up quickly instead of retrying', async () => {
    const requestSpy = spyOn(HttpClient.prototype, 'request').mockResolvedValue(
      { data: { valid: true, wordLength: 5, message: 'ok' } },
    );

    await validateWordleGuess('g1', 'termo');

    expect(requestSpy).toHaveBeenCalledWith(
      expect.stringContaining('/api/wordle/validate/g1'),
      expect.objectContaining({ timeout: 2000, retries: 0 }),
    );
    requestSpy.mockRestore();
  });
});
