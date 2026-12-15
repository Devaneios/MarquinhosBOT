import '@/i18n';
import { RoomConnectionContext } from '@/platform/realtime/colyseus/RoomConnectionContext';
import type { ActivityMessage } from '@/platform/realtime/colyseus/connection';
import type { GameId } from '@marquinhos/contracts/activity/gameId';
import type { RoomMemberRole } from '@marquinhos/contracts/activity/room';
import { act, render } from '@testing-library/react';
import { afterEach, expect, it, jest, mock } from 'bun:test';
import { StrictMode } from 'react';

const setActivity = mock(async (_payload: unknown) => {});
mock.module('@/platform/discord/sdk', () => ({
  isMock: false,
  discordSdk: { commands: { setActivity } },
}));
const { GamePresence } = await import('@/games/shared/presence/GamePresence');
const { default: RoomProgress } = await import('./RoomProgress');
afterEach(() => {
  jest.useRealTimers();
  setActivity.mockClear();
});

function room() {
  jest.useFakeTimers();
  const listeners = new Set<(raw: ActivityMessage) => void>();
  function screen(game: GameId, role: RoomMemberRole = 'player') {
    return (
      <StrictMode>
        <RoomConnectionContext.Provider
          value={{
            connectionState: 'connected',
            role,
            currentUserId: 'private',
            isHost: false,
            send: () => {},
            subscribe: (listener) => {
              listeners.add(listener);
              return () => {
                listeners.delete(listener);
              };
            },
            roomState: {
              game,
              maxPlayers: 4,
              queueEnabled: true,
              hostUserId: null,
              matchInProgress: true,
              members: [
                { userId: 'private', role },
                { userId: 'friend', role: 'player' },
              ],
            },
          }}
        >
          <GamePresence game={game} room>
            <RoomProgress />
          </GamePresence>
        </RoomConnectionContext.Provider>
      </StrictMode>
    );
  }
  const { rerender, unmount } = render(screen('hangman'));
  return {
    change: (game: GameId, role?: RoomMemberRole) =>
      rerender(screen(game, role)),
    message: (type: string, payload: unknown) =>
      act(() => {
        expect(listeners.size).toBe(1);
        listeners.forEach((f) => f({ type, payload }));
      }),
    check: (details: string, state: string, players = 2) => {
      act(() => jest.advanceTimersByTime(4200));
      expect(setActivity).toHaveBeenLastCalledWith({
        activity: {
          details,
          state,
          party: { size: [players, 4] },
          assets: expect.objectContaining({ large_image: expect.any(String) }),
          timestamps: { start: expect.any(Number) },
        },
      });
    },
    close: () => {
      unmount();
      expect(listeners.size).toBe(0);
      expect(setActivity).toHaveBeenLastCalledWith({ activity: null });
    },
  };
}

it('clears old game progress, hides private payloads and gives room roles priority', () => {
  const r = room();
  r.message('init', {
    revealedWord: 'secret',
    guessedLetters: ['a'],
    strikes: 5,
    maxStrikes: 6,
    gameOver: false,
    won: false,
  });
  r.check('Jogando Forca', 'Última chance de descobrir a palavra');
  r.change('trivia-quiz');
  r.message('state_update', {
    currentQuestionIndex: 2,
    questionText: 'secret',
    options: ['answer'],
    questionStartedAtMs: 0,
    questionTimerMs: 3000,
    playerScores: [],
    finished: false,
  });
  r.check('Jogando Quiz', 'Pergunta 3 em andamento');
  r.change('trivia-quiz', 'spectator');
  r.check('Assistindo a Quiz', 'Acompanhando a partida · 1 em jogo', 1);
  r.change('trivia-quiz', 'queued');
  r.check('Na fila de Quiz', 'Na fila para a próxima partida', 1);
  r.close();
});

it('summarizes race, search, mines and boggle events without sharing answers', () => {
  const r = room();
  r.change('wordle-race');
  r.message('init', {
    targetWordLength: 5,
    maxAttempts: 6,
    players: [],
    firstSolver: null,
    gameOver: false,
    currentPlayerGuesses: [],
    currentPlayerSolved: false,
    currentPlayerExhausted: false,
  });
  r.message('guess_submitted', {
    userId: 'friend',
    guess: 'secret',
    feedback: [],
    attempts: 4,
    solved: false,
  });
  r.check('Jogando Terminhos multiplayer', 'Tentativa 1 de 6');
  r.message('player_solved', { userId: 'private', firstSolver: true });
  r.check('Jogando Terminhos multiplayer', 'Chegou em primeiro!');
  r.change('word-search-race');
  r.message('game_over', { reason: 'completed', scores: {} });
  r.check('Jogando Caça-palavras', 'Todas as palavras encontradas!');
  r.change('minesweeper-versus');
  r.message('init', {
    grid: [[{ revealed: true }]],
    width: 1,
    height: 1,
    scores: {},
    gameOver: false,
  });
  r.check('Jogando Campo minado', 'Explorando o campo · casas abertas: 1');
  r.change('boggle-word-race');
  r.message('word_accepted', {
    userId: 'private',
    word: 'secret',
    points: 1,
    totalScore: 1,
  });
  r.check('Jogando Corrida de palavras', 'Mais uma palavra encontrada!');
  r.close();
});
