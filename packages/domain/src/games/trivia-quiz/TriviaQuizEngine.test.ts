import { TriviaQuizEngine } from '@marquinhos/domain/games/trivia-quiz/TriviaQuizEngine';
import type { Question } from '@marquinhos/domain/games/trivia-quiz/types';
import { describe, expect, test } from 'bun:test';

const QUESTIONS: Question[] = [
  {
    id: 'q1',
    text: 'Capital of France?',
    options: ['London', 'Paris', 'Berlin', 'Rome'],
    correctIndex: 1,
    category: 'geo',
  },
];

describe('TriviaQuizEngine', () => {
  test('returns false when submitAnswer is called before startGame', () => {
    const engine = new TriviaQuizEngine(QUESTIONS);
    engine.addPlayer('u1');

    expect(engine.submitAnswer('u1', 1, Date.now())).toBe(false);
  });

  test('returns false when submitAnswer is called after the quiz finishes', () => {
    const engine = new TriviaQuizEngine(QUESTIONS);
    engine.addPlayer('u1');
    engine.startGame();

    expect(engine.advanceQuestion()).toBe(false);
    expect(engine.getState().finished).toBe(true);
    expect(engine.submitAnswer('u1', 1, Date.now())).toBe(false);
  });

  test('clamps negative elapsed time so points never exceed 1000', () => {
    const engine = new TriviaQuizEngine(QUESTIONS);
    engine.addPlayer('u1');
    engine.startGame();

    const startedAt = engine.getState().questionStartedAtMs;
    expect(engine.submitAnswer('u1', 1, startedAt - 5_000)).toBe(true);
    expect(engine.getState().players.get('u1')?.totalScore).toBe(1000);
  });
});
