import '@/i18n';
import type { ActivityMessage } from '@/platform/realtime/colyseus/connection';
import { AchievementBanners } from '@/shared/achievements/AchievementBanners';
import type { WordleUserConfig } from '@marquinhos/contracts/wordle';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, jest, mock, spyOn } from 'bun:test';
import { MemoryRouter } from 'react-router-dom';

let deliverMessage: (message: ActivityMessage) => void = () => {
  throw new Error('Wordle room is not connected');
};
let connectionState = 'connected';

mock.module('@/platform/realtime/colyseus/useColyseusRoom', () => ({
  useColyseusRoom(
    _game: string,
    _session: unknown,
    _endpoint: string,
    onMessage: (message: ActivityMessage) => void,
  ) {
    deliverMessage = onMessage;
    return {
      send: () => {},
      connectionState,
      role: null,
    };
  },
}));

const keyboardConfig = {
  invertActionKeys: false,
  enableSounds: false,
  enableSpaceKey: true,
  enableArrowKeys: true,
} satisfies WordleUserConfig;

afterEach(() => {
  connectionState = 'connected';
  jest.useRealTimers();
});

function renderBoard(
  WordleBoard: typeof import('./WordleBoard').WordleBoard,
  identity?: { accessToken: string; guildId: string; userId: string },
  appearance: 'default' | 'christmas' = 'default',
) {
  return render(
    <AchievementBanners>
      <MemoryRouter>
        <WordleBoard
          session={{ token: 'token-1', roomKey: 'wordle-user-1' }}
          appearance={appearance}
          config={keyboardConfig}
          onSaveConfig={async () => {}}
          {...identity}
        />
      </MemoryRouter>
    </AchievementBanners>,
  );
}

function initializeBoard() {
  act(() => {
    deliverMessage({
      type: 'init',
      payload: {
        wordLength: 5,
        date: '2026-10-29',
        guesses: [],
        solved: false,
        attempts: 0,
      },
    });
  });
}

function findKey(container: HTMLElement, label: string): HTMLElement {
  const key = Array.from(container.querySelectorAll('.hg-button')).find(
    (element) => element.querySelector('.keycap-text')?.textContent === label,
  );
  if (!(key instanceof HTMLElement)) {
    throw new Error(`Expected ${label} key to render`);
  }
  return key;
}

describe('WordleBoard focus keyboard', () => {
  it('moves the focused letter when space and arrow keycaps are pressed', async () => {
    const { WordleBoard } = await import(`./WordleBoard.tsx?${Math.random()}`);
    const { container } = render(
      <MemoryRouter>
        <WordleBoard
          session={{ token: 'token-1', roomKey: 'wordle-user-1' }}
          config={keyboardConfig}
          onSaveConfig={async () => {}}
        />
      </MemoryRouter>,
    );
    act(() => {
      deliverMessage({
        type: 'init',
        payload: {
          wordLength: 5,
          date: '2026-10-29',
          guesses: [],
          solved: false,
          attempts: 0,
        },
      });
    });

    fireEvent.pointerDown(findKey(container, 'ESPAÇO'));
    expect(document.activeElement?.getAttribute('aria-label')).toBe(
      screen
        .getByRole('textbox', { name: /letra 2/i })
        .getAttribute('aria-label'),
    );

    fireEvent.pointerDown(findKey(container, '>>'));
    expect(document.activeElement?.getAttribute('aria-label')).toBe(
      screen
        .getByRole('textbox', { name: /letra 5/i })
        .getAttribute('aria-label'),
    );
  });

  it('moves focus between letters with physical arrow and space keys when the extra keycaps are hidden', async () => {
    const { WordleBoard } = await import(`./WordleBoard.tsx?${Math.random()}`);
    render(
      <AchievementBanners>
        <MemoryRouter>
          <WordleBoard
            session={{ token: 'token-1', roomKey: 'wordle-user-1' }}
            config={{
              invertActionKeys: false,
              enableSounds: false,
              enableSpaceKey: false,
              enableArrowKeys: false,
            }}
            onSaveConfig={async () => {}}
          />
        </MemoryRouter>
      </AchievementBanners>,
    );
    initializeBoard();
    const input = await screen.findByRole(
      'textbox',
      { name: /letra 1/i },
      { timeout: 4_000 },
    );
    await waitFor(() => expect(document.activeElement).toBe(input));
    const cells = screen.getAllByRole('textbox');

    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(cells[1]);

    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(cells[2]);

    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(cells[1]);

    fireEvent.keyDown(document.activeElement!, { key: ' ' });
    expect(document.activeElement).toBe(cells[2]);
  });
});

describe('WordleBoard focus recovery', () => {
  async function renderInitializedBoard() {
    const { WordleBoard } = await import(`./WordleBoard.tsx?${Math.random()}`);
    renderBoard(WordleBoard);
    initializeBoard();
    const input = await screen.findByRole(
      'textbox',
      { name: /letra 1/i },
      { timeout: 4_000 },
    );
    await waitFor(() => expect(document.activeElement).toBe(input));
    return screen.getAllByRole('textbox');
  }

  it('keeps typing from the first empty cell after the board loses focus', async () => {
    const cells = await renderInitializedBoard();
    for (const letter of ['t', 'o', 'r'])
      fireEvent.keyDown(document.activeElement!, { key: letter });
    (document.activeElement as HTMLElement).blur();
    expect(document.activeElement).toBe(document.body);
    fireEvent.keyDown(document.body, { key: 'a' });
    expect(cells.map((cell) => (cell as HTMLInputElement).value)).toEqual([
      'T',
      'O',
      'R',
      'A',
      '',
    ]);
    expect(document.activeElement).toBe(cells[4]);
    fireEvent.keyDown(document.activeElement!, { key: 'e' });
    expect((cells[4] as HTMLInputElement).value).toBe('E');
  });

  it('starts typing on the first cell when the empty row loses focus', async () => {
    const cells = await renderInitializedBoard();
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: 't' });
    expect((cells[0] as HTMLInputElement).value).toBe('T');
    expect(document.activeElement).toBe(cells[1]);
  });

  it('deletes the last typed letter when backspace recovers focus', async () => {
    const cells = await renderInitializedBoard();
    for (const letter of ['t', 'o'])
      fireEvent.keyDown(document.activeElement!, { key: letter });
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: 'Backspace' });
    expect(cells.map((cell) => (cell as HTMLInputElement).value)).toEqual([
      'T',
      '',
      '',
      '',
      '',
    ]);
    expect(document.activeElement).toBe(cells[1]);
  });

  it('does not steal typing from another focused control', async () => {
    const cells = await renderInitializedBoard();
    const button = screen
      .getAllByRole('button')
      .find((element) => !element.classList.contains('hg-button'));
    if (!(button instanceof HTMLElement))
      throw new Error('Expected a non-keyboard button to render');
    act(() => button.focus());
    fireEvent.keyDown(button, { key: 't' });
    expect((cells[0] as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(button);
  });
});

describe('WordleBoard screen transitions', () => {
  it('hides the collection when the API disables achievements', async () => {
    const { WordleBoard } = await import(`./WordleBoard.tsx?${Math.random()}`);
    renderBoard(WordleBoard);
    act(() =>
      deliverMessage({
        type: 'init',
        payload: {
          wordLength: 5,
          date: '2026-10-29',
          guesses: [],
          solved: false,
          attempts: 0,
          achievementOverview: {
            enabled: false,
            achievements: [],
            stats: {
              played: 0,
              wins: 0,
              winRate: 0,
              currentStreak: 0,
              bestStreak: 0,
              distribution: [0, 0, 0, 0, 0, 0, 0, 0],
            },
          },
        },
      }),
    );
    expect(
      screen.queryByRole('button', { name: 'Abrir conquistas do Terminhos' }),
    ).toBeNull();
    expect(screen.getByRole('textbox', { name: /letra 1/i })).toBeTruthy();
  });

  it('keeps the achievement collection accessible with the profile editors and album hidden', async () => {
    const { WordleBoard } = await import(`./WordleBoard.tsx?${Math.random()}`);
    renderBoard(WordleBoard, {
      accessToken: 'activity-token',
      guildId: 'guild-1',
      userId: 'user-1',
    });
    initializeBoard();

    const albumVisible =
      screen.queryByRole('button', { name: 'Abrir álbum da comunidade' }) !==
      null;
    fireEvent.click(
      screen.getByRole('button', { name: 'Abrir conquistas do Terminhos' }),
    );
    expect(screen.getByRole('heading', { name: 'Conquistas' })).toBeTruthy();
    expect({
      albumVisible,
      showcaseVisible:
        screen.queryByRole('region', { name: 'Vitrine pessoal' }) !== null,
      rewardsVisible:
        screen.queryByRole('region', { name: 'Recompensas pessoais' }) !== null,
    }).toEqual({
      albumVisible: false,
      showcaseVisible: false,
      rewardsVisible: false,
    });
  });

  it('shows a new achievement even if the initial collection failed to load', async () => {
    jest.useFakeTimers();
    const { WordleBoard } = await import(`./WordleBoard.tsx?${Math.random()}`);
    const rendered = renderBoard(WordleBoard);
    initializeBoard();
    act(() =>
      deliverMessage({
        type: 'guess_result',
        payload: {
          guess: 'termo',
          feedback: ['correct', 'correct', 'correct', 'correct', 'correct'],
          guesses: [
            {
              guess: 'termo',
              feedback: ['correct', 'correct', 'correct', 'correct', 'correct'],
            },
          ],
          solved: true,
          attempts: 1,
          wordLength: 5,
          achievementBaseline: ['old'],
        },
      }),
    );
    act(() => jest.advanceTimersByTime(10_000));
    const stats = {
      played: 1,
      wins: 1,
      winRate: 100,
      currentStreak: 1,
      bestStreak: 1,
      distribution: [1, 0, 0, 0, 0, 0, 0, 0],
    };
    const old = {
      id: 'old',
      name: 'Conquista antiga',
      description: 'Antiga',
      icon: '🏆',
      rarity: 'common',
      rewardXp: 25,
      unlockedAt: '2026-10-01T12:00:00.000Z',
    };
    const fresh = {
      ...old,
      id: 'new',
      name: 'Conquista nova',
      unlockedAt: '2026-10-29T12:00:00.000Z',
    };
    act(() =>
      deliverMessage({
        type: 'achievement_refresh_result',
        payload: {
          requestId: 1,
          pending: false,
          overview: { stats, achievements: [old, fresh] },
        },
      }),
    );
    expect(screen.getByText('Conquista nova')).toBeTruthy();
    expect(screen.queryByText('Conquista antiga')).toBeNull();
    expect(screen.getByText('+25 XP')).toBeTruthy();
    rendered.unmount();
  });
  it('shows a recovered achievement in an already open board', async () => {
    jest.useFakeTimers();
    const { WordleBoard } = await import(`./WordleBoard.tsx?${Math.random()}`);
    const rendered = renderBoard(WordleBoard);
    const stats = {
      played: 0,
      wins: 0,
      winRate: 0,
      currentStreak: 0,
      bestStreak: 0,
      distribution: [0, 0, 0, 0, 0, 0, 0, 0],
    };
    const achievement = {
      id: 'wordle_first_win',
      name: 'Primeira palavra',
      description: 'Acerte sua primeira palavra.',
      icon: '🟩',
      rarity: 'common',
      rewardXp: 25,
      unlockedAt: null,
    };
    act(() =>
      deliverMessage({
        type: 'init',
        payload: {
          wordLength: 5,
          date: '2026-10-29',
          guesses: [],
          solved: false,
          attempts: 0,
          achievementOverview: { stats, achievements: [achievement] },
        },
      }),
    );
    act(() =>
      deliverMessage({
        type: 'guess_result',
        payload: {
          guess: 'termo',
          feedback: ['correct', 'correct', 'correct', 'correct', 'correct'],
          guesses: [
            {
              guess: 'termo',
              feedback: ['correct', 'correct', 'correct', 'correct', 'correct'],
            },
          ],
          solved: true,
          attempts: 1,
          wordLength: 5,
        },
      }),
    );
    expect(screen.queryByText(/conquista desbloqueada/i)).toBeNull();
    act(() => jest.advanceTimersByTime(10_000));
    act(() =>
      deliverMessage({
        type: 'achievement_refresh_result',
        payload: {
          requestId: 1,
          pending: false,
          overview: {
            stats: { ...stats, played: 1, wins: 1, winRate: 100 },
            achievements: [
              { ...achievement, unlockedAt: '2026-10-29T12:00:00.000Z' },
            ],
          },
        },
      }),
    );
    expect(screen.getByText(/conquista desbloqueada/i)).toBeTruthy();
    expect(screen.getByText('Primeira palavra')).toBeTruthy();
    expect(screen.getByText('+25 XP')).toBeTruthy();
    rendered.unmount();
  });
  it('keeps the connecting screen until the room sends the board', async () => {
    const { WordleBoard } = await import(`./WordleBoard.tsx?${Math.random()}`);
    renderBoard(WordleBoard);
    expect(screen.getByText('INICIANDO…')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    initializeBoard();
    expect(screen.getAllByRole('textbox')).toHaveLength(5);
  });

  it('shows a way back when the room fails before sending the board', async () => {
    connectionState = 'error';
    const { WordleBoard } = await import(`./WordleBoard.tsx?${Math.random()}`);
    renderBoard(WordleBoard);
    expect(screen.getByText(/conexão perdida/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /voltar/i })).toBeTruthy();
  });

  it('opens settings and returns to the board', async () => {
    const { WordleBoard } = await import(`./WordleBoard.tsx?${Math.random()}`);
    renderBoard(WordleBoard);
    initializeBoard();
    fireEvent.click(
      screen.getByRole('button', { name: /abrir configurações/i }),
    );
    expect(
      screen.getByRole('switch', { name: /inverter ações/i }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /voltar/i }));
    expect(screen.getAllByRole('textbox')).toHaveLength(5);
  });

  it('shows an unlock toast on guess_result and opens the achievements collection screen', async () => {
    const originalMatchMedia = window.matchMedia.bind(window);
    const media = spyOn(window, 'matchMedia').mockImplementation((query) => {
      const result = originalMatchMedia(query);
      Object.defineProperty(result, 'matches', { value: true });
      return result;
    });
    try {
      const { WordleBoard } = await import(
        `./WordleBoard.tsx?${Math.random()}`
      );
      renderBoard(WordleBoard);
      act(() => {
        deliverMessage({
          type: 'init',
          payload: {
            wordLength: 5,
            date: '2026-10-29',
            guesses: [],
            solved: false,
            attempts: 0,
            achievementOverview: {
              stats: {
                played: 0,
                wins: 0,
                winRate: 0,
                currentStreak: 0,
                bestStreak: 0,
                distribution: [0, 0, 0, 0, 0, 0, 0, 0],
              },
              achievements: [
                {
                  id: 'wordle_first_win',
                  name: 'Primeira palavra',
                  description: 'Acerte sua primeira palavra.',
                  icon: '🟩',
                  rarity: 'common',
                  rewardXp: 25,
                  unlockedAt: null,
                },
              ],
            },
          },
        });
      });

      act(() => {
        deliverMessage({
          type: 'guess_result',
          payload: {
            guess: 'termo',
            feedback: ['correct', 'correct', 'correct', 'correct', 'correct'],
            guesses: [
              {
                guess: 'termo',
                feedback: [
                  'correct',
                  'correct',
                  'correct',
                  'correct',
                  'correct',
                ],
              },
            ],
            solved: true,
            attempts: 1,
            wordLength: 5,
            achievementUpdate: {
              overview: {
                stats: {
                  played: 1,
                  wins: 1,
                  winRate: 100,
                  currentStreak: 1,
                  bestStreak: 1,
                  distribution: [1, 0, 0, 0, 0, 0, 0, 0],
                },
                achievements: [
                  {
                    id: 'wordle_first_win',
                    name: 'Primeira palavra',
                    description: 'Acerte sua primeira palavra.',
                    icon: '🟩',
                    rarity: 'common',
                    rewardXp: 25,
                    unlockedAt: '2026-10-24T04:15:00.000Z',
                  },
                ],
              },
              unlockedIds: ['wordle_first_win'],
            },
          },
        });
      });

      expect(screen.getByText(/conquista desbloqueada/i)).toBeTruthy();
      expect(screen.getByText('Primeira palavra')).toBeTruthy();
      expect(screen.getByText('+25 XP')).toBeTruthy();

      const cta = screen.getByRole('button', { name: /ver conquistas/i });
      expect(cta).toBeTruthy();
      fireEvent.click(cta);
      expect(screen.getByRole('heading', { name: /conquistas/i })).toBeTruthy();
      expect(screen.getByText('1 de 1 desbloqueadas')).toBeTruthy();
      expect(screen.getByText(/conquista desbloqueada/i)).toBeTruthy();
      expect(
        screen.getByRole('button', { name: /Primeira palavra.*Desbloqueada/i }),
      ).toBeTruthy();
      fireEvent.click(
        screen.getByRole('button', { name: /fechar conquista desbloqueada/i }),
      );
      expect(
        document
          .querySelector('.achievement-banner-row')
          ?.getAttribute('data-leaving'),
      ).toBe('true');

      fireEvent.click(screen.getByRole('button', { name: /voltar/i }));
      expect(screen.queryByRole('heading', { name: /conquistas/i })).toBeNull();
    } finally {
      media.mockRestore();
    }
  });

  it('queues all four rarity previews on each click with at most three visible', async () => {
    jest.useFakeTimers();
    const previousDev = process.env.DEV;
    process.env.DEV = 'true';
    try {
      const { WordleBoard } = await import(
        `./WordleBoard.tsx?${Math.random()}`
      );
      renderBoard(WordleBoard);
      initializeBoard();

      const button = screen.getByRole('button', {
        name: 'Testar banner de conquista',
      });
      fireEvent.click(button);
      fireEvent.click(button);

      expect(
        screen.getAllByRole('status').map((banner) => banner.textContent),
      ).toEqual([
        expect.stringContaining('Épica'),
        expect.stringContaining('Rara'),
        expect.stringContaining('Comum'),
      ]);
      for (const button of screen.getAllByRole('button', {
        name: /fechar conquista desbloqueada/i,
      }))
        fireEvent.click(button);
      act(() => jest.advanceTimersByTime(1100));
      expect(
        screen.getAllByRole('status').map((banner) => banner.textContent),
      ).toEqual([
        expect.stringContaining('Rara'),
        expect.stringContaining('Comum'),
        expect.stringContaining('Lendária'),
      ]);
      for (const button of screen.getAllByRole('button', {
        name: /fechar conquista desbloqueada/i,
      }))
        fireEvent.click(button);
      act(() => jest.advanceTimersByTime(1100));
      expect(
        screen.getAllByRole('status').map((banner) => banner.textContent),
      ).toEqual([
        expect.stringContaining('Lendária'),
        expect.stringContaining('Épica'),
      ]);
    } finally {
      if (previousDev === undefined) delete process.env.DEV;
      else process.env.DEV = previousDev;
    }
  });

  it('stacks unlocked achievements and dismisses them in order', async () => {
    const { WordleBoard } = await import(`./WordleBoard.tsx?${Math.random()}`);
    renderBoard(WordleBoard);
    initializeBoard();
    jest.useFakeTimers();

    act(() => {
      deliverMessage({
        type: 'guess_result',
        payload: {
          guess: 'termo',
          feedback: ['correct', 'correct', 'correct', 'correct', 'correct'],
          guesses: [
            {
              guess: 'termo',
              feedback: ['correct', 'correct', 'correct', 'correct', 'correct'],
            },
          ],
          solved: true,
          attempts: 1,
          wordLength: 5,
          achievementUpdate: {
            overview: {
              stats: {
                played: 1,
                wins: 1,
                winRate: 100,
                currentStreak: 1,
                bestStreak: 1,
                distribution: [1, 0, 0, 0, 0, 0, 0, 0],
              },
              achievements: [
                {
                  id: 'wordle_first_win',
                  family: 'wins',
                  name: 'Primeira palavra',
                  description: 'Acerte sua primeira palavra.',
                  icon: '🟩',
                  rarity: 'common',
                  rewardXp: 25,
                  hidden: false,
                  unlockedAt: '2026-10-24T04:15:00.000Z',
                },
                {
                  id: 'wordle_solved_in_1',
                  family: 'precision',
                  name: 'Na mosca',
                  description: 'Acerte na primeira tentativa.',
                  icon: '🍀',
                  rarity: 'epic',
                  rewardXp: 100,
                  hidden: false,
                  unlockedAt: '2026-10-24T04:15:00.000Z',
                },
              ],
            },
            unlockedIds: ['wordle_first_win', 'wordle_solved_in_1'],
          },
        },
      });
    });

    expect(
      screen.getAllByRole('status').map((banner) => banner.textContent),
    ).toEqual([
      expect.stringContaining('Na mosca'),
      expect.stringContaining('Primeira palavra'),
    ]);

    act(() => jest.advanceTimersByTime(4500));
    expect(screen.getByText('Primeira palavra')).toBeTruthy();
    expect(screen.getAllByRole('status')).toHaveLength(1);

    act(() => jest.advanceTimersByTime(1100));
    expect(screen.queryByText('Primeira palavra')).toBeNull();
    expect(screen.getByText('Na mosca')).toBeTruthy();

    act(() => jest.advanceTimersByTime(40));
    expect(screen.queryByRole('status')).toBeNull();
    act(() => jest.advanceTimersByTime(1100));
    expect(screen.queryByText('Na mosca')).toBeNull();
  });
});

const recordedStats = {
  played: 12,
  wins: 9,
  winRate: 75,
  currentStreak: 3,
  bestStreak: 5,
  distribution: [0, 1, 2, 3, 2, 1, 0, 0],
};
function awardDuringGuess(solved: boolean) {
  const feedback = solved
    ? ['correct', 'correct', 'correct', 'correct', 'correct']
    : ['present', 'present', 'present', 'present', 'present'];
  act(() =>
    deliverMessage({
      type: 'guess_result',
      payload: {
        guess: 'termo',
        feedback,
        guesses: [{ guess: 'termo', feedback }],
        solved,
        attempts: 1,
        wordLength: 5,
        achievementUpdate: {
          overview: {
            stats: recordedStats,
            achievements: [
              {
                id: 'wordle_first_win',
                family: 'wins',
                name: 'Primeira palavra',
                description: 'Acerte sua primeira palavra.',
                icon: '🟩',
                rarity: 'common',
                rewardXp: 25,
                hidden: false,
                unlockedAt: '2026-10-29T12:00:00.000Z',
                progress: null,
                holdersPercent: 10,
              },
            ],
          },
          unlockedIds: ['wordle_first_win'],
        },
      },
    }),
  );
}

describe('WordleBoard achievement detail and stats integration', () => {
  it('retains a banner click through reveal, blocks board typing in the detail, and restores a valid board control', async () => {
    jest.useFakeTimers();
    const { WordleBoard } = await import(`./WordleBoard.tsx?${Math.random()}`);
    const tree = renderBoard(WordleBoard);
    initializeBoard();
    awardDuringGuess(false);
    fireEvent.click(screen.getByRole('button', { name: 'Ver conquista' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    // The clicked banner can finish exiting before the pending detail opens.
    fireEvent.click(
      screen.getByRole('button', { name: /fechar conquista desbloqueada/i }),
    );
    act(() => jest.advanceTimersByTime(2000));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(
      screen
        .getAllByRole('textbox')
        .every((input) => input.hasAttribute('disabled')),
    ).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: 'a' });
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
    expect(
      screen
        .getAllByRole('textbox')
        .every((input) => input.getAttribute('value') === ''),
    ).toBe(true);
    act(() => jest.advanceTimersByTime(30000));
    fireEvent.keyDown(window, { key: 'Escape' });
    act(() => jest.advanceTimersByTime(32));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(
      document.activeElement ===
        screen.getByRole('button', { name: 'Abrir conquistas do Terminhos' }),
    ).toBe(true);
    fireEvent.keyDown(screen.getAllByRole('textbox')[0]!, { key: 'a' });
    expect(screen.getAllByRole('textbox')[0]?.getAttribute('value')).toBe('A');
    tree.unmount();
  });

  it('keeps the Christmas palette on the results and dedicated stats screen', async () => {
    jest.useFakeTimers();
    const { WordleBoard } = await import(`./WordleBoard.tsx?${Math.random()}`);
    const tree = renderBoard(WordleBoard, undefined, 'christmas');
    initializeBoard();
    awardDuringGuess(true);
    act(() => jest.advanceTimersByTime(2000));
    const themedStats = () =>
      tree.container.querySelector(
        '.wordle-christmas-results [data-stat="played"]',
      );
    expect(themedStats()).toBeTruthy();
    expect(
      tree.container.querySelector('.wordle-christmas-results summary'),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: /abrir estatísticas/i }),
    );
    expect(screen.getByRole('heading', { name: 'Estatísticas' })).toBeTruthy();
    expect(themedStats()).toBeTruthy();
  });

  it('opens separate stats and returns without losing the draft', async () => {
    const { WordleBoard } = await import(`./WordleBoard.tsx?${Math.random()}`);
    renderBoard(WordleBoard);
    initializeBoard();
    fireEvent.keyDown(screen.getAllByRole('textbox')[0]!, { key: 'a' });
    fireEvent.click(
      screen.getByRole('button', { name: /abrir estatísticas/i }),
    );
    expect(screen.getByRole('heading', { name: 'Estatísticas' })).toBeTruthy();
    expect(screen.getByText(/carregando estatísticas/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /voltar/i }));
    expect(screen.getAllByRole('textbox')[0]?.getAttribute('value')).toBe('A');
  });

  it('replaces both keyboard instances with full statistics only after the winning reveal', async () => {
    jest.useFakeTimers();
    const { WordleBoard } = await import(`./WordleBoard.tsx?${Math.random()}`);
    const tree = renderBoard(WordleBoard);
    initializeBoard();
    expect(
      tree.container.querySelectorAll('.hg-button').length,
    ).toBeGreaterThan(0);
    awardDuringGuess(true);
    expect(
      tree.container.querySelectorAll('.hg-button').length,
    ).toBeGreaterThan(0);
    expect(tree.container.querySelector('[data-stat="played"]')).toBeNull();
    act(() => jest.advanceTimersByTime(2000));
    expect(tree.container.querySelectorAll('.hg-button')).toHaveLength(0);
    expect(
      tree.container.querySelector('[data-stat="played"]')?.textContent,
    ).toContain('12');
    expect(
      tree.container.querySelector('[data-stat="wins"]')?.textContent,
    ).toContain('9');
    expect(
      tree.container.querySelectorAll('[data-distribution-bucket]'),
    ).toHaveLength(8);
    expect(tree.container.querySelector('main')?.className).toContain(
      'overflow-y-auto',
    );
    expect(tree.container.querySelectorAll('.termo-tile')).toHaveLength(5);
    tree.unmount();
  });
});
