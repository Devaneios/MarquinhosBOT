import '@/i18n';
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, jest, mock } from 'bun:test';

const setActivity = mock(async (_payload: unknown) => {});
mock.module('@/platform/discord/sdk', () => ({
  isMock: false,
  discordSdk: { commands: { setActivity } },
}));
const { useWordlePresence } = await import('./useWordlePresence');
type Progress = Parameters<typeof useWordlePresence>[0];
const initial: Progress = {
  screen: 'playing',
  connected: true,
  attempts: 0,
  feedback: undefined,
  solved: false,
  wordLength: 5,
  streak: 0,
};
afterEach(() => {
  jest.useRealTimers();
  setActivity.mockClear();
});

it('publishes only summaries and keeps one clock across screens and attempts', () => {
  jest.useFakeTimers();
  const start = Math.floor(Date.now() / 1000);
  const { rerender, unmount } = renderHook(useWordlePresence, {
    initialProps: initial,
  });
  const check = (patch: Partial<Progress>, state: string) => {
    rerender({ ...initial, ...patch });
    act(() => jest.advanceTimersByTime(4100));
    expect(setActivity).toHaveBeenLastCalledWith({
      activity: { details: 'Jogando Terminhos', state, timestamps: { start } },
    });
  };
  check({}, '5 letras · pensando no primeiro palpite');
  check(
    { attempts: 1, feedback: Array(5).fill('absent') },
    'Tentativa 2 · buscando novas letras',
  );
  check(
    {
      attempts: 2,
      feedback: ['correct', 'correct', 'correct', 'correct', 'absent'],
    },
    'Tentativa 3 · falta uma letra!',
  );
  check(
    { attempts: 3, feedback: Array(5).fill('present') },
    'Tentativa 4 · colocando as letras em ordem',
  );
  check({ attempts: 8 }, '5 letras · tentativa 9');
  check(
    { attempts: 9, solved: true, streak: 4 },
    'Acertou em 9 tentativas · 4 dias seguidos',
  );
  check({ screen: 'stats' }, 'Conferindo as estatísticas');
  check({ screen: 'settings' }, 'Ajustando o teclado');
  check({ screen: 'achievements' }, 'Explorando as conquistas');
  check({ screen: 'detail' }, 'Conferindo uma conquista');
  check({ connected: false }, 'Aguardando conexão');
  check({ attempts: 1, solved: true }, 'Acertou de primeira!');
  unmount();
  expect(setActivity).toHaveBeenLastCalledWith({ activity: null });
});

it('coalesces rapid changes, tolerates rejection and cancels pending writes on exit', () => {
  jest.useFakeTimers();
  setActivity.mockRejectedValueOnce(new Error('RPC unavailable'));
  const { rerender, unmount } = renderHook(useWordlePresence, {
    initialProps: initial,
  });
  act(() => jest.advanceTimersByTime(500));
  rerender({ ...initial, screen: 'stats' });
  rerender({ ...initial, screen: 'settings' });
  act(() => jest.advanceTimersByTime(500));
  expect(setActivity).toHaveBeenCalledTimes(1);
  unmount();
  act(() => jest.advanceTimersByTime(5000));
  expect(setActivity).toHaveBeenCalledTimes(2);
  expect(setActivity).toHaveBeenLastCalledWith({ activity: null });
});
