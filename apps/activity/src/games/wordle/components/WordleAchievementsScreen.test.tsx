import '@/i18n';
import type {
  WordleAchievementStatus,
  WordlePlayerStats,
} from '@marquinhos/contracts/wordle';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, mock } from 'bun:test';
import { WordleAchievementsScreen } from './WordleAchievementsScreen';
import { WordleStatsPanel } from './WordleStatsPanel';

const sampleStats: WordlePlayerStats = {
  played: 20,
  wins: 17,
  winRate: 85,
  currentStreak: 4,
  bestStreak: 9,
  distribution: [2, 5, 6, 3, 1, 0, 0, 0],
};

const sampleAchievements: WordleAchievementStatus[] = [
  {
    id: 'wordle_first_win',
    family: 'wins',
    name: 'Primeira palavra',
    description: 'Acerte sua primeira palavra do dia no Terminhos.',
    icon: '🟩',
    rarity: 'common',
    rewardXp: 25,
    hidden: false,
    unlockedAt: '2026-10-24T04:00:00.000Z',
    progress: { current: 1, target: 1 },
    holdersPercent: 88,
  },
  {
    id: 'wordle_wins_10',
    family: 'wins',
    name: 'Dez palavras',
    description: 'Acerte a palavra diária em 10 dias.',
    icon: '📚',
    rarity: 'rare',
    rewardXp: 100,
    hidden: false,
    unlockedAt: null,
    progress: { current: 7, target: 10 },
    holdersPercent: 35.5,
  },
  {
    id: 'wordle_streak_7',
    family: 'streak',
    name: 'Semana perfeita',
    description: 'Mantenha uma sequência de 7 dias acertando o Terminhos.',
    icon: '🔥',
    rarity: 'epic',
    rewardXp: 150,
    hidden: false,
    unlockedAt: null,
    progress: { current: 4, target: 7 },
    holdersPercent: 12,
  },
  {
    id: 'wordle_night_owl',
    family: 'timing',
    name: '',
    description: '',
    icon: '❔',
    rarity: 'common',
    rewardXp: 50,
    hidden: true,
    unlockedAt: null,
    progress: null,
    holdersPercent: 4,
  },
];

describe('WordleAchievementsScreen', () => {
  it('shows the current DEVANEIOS row prefix as capped progress', () => {
    const devaneios: WordleAchievementStatus = {
      ...sampleAchievements[0]!,
      id: 'wordle_v2_devaneios_rows',
      family: 'vocabulary',
      name: 'DEVANEIOS',
      description: 'Forme DEVANEIOS na mesma linha ao longo de vários dias.',
      icon: '🔤',
      rarity: 'legendary',
      rewardXp: 300,
      unlockedAt: null,
      progress: { current: 4, target: 9 },
    };
    render(
      <WordleAchievementsScreen achievements={[devaneios]} onBack={() => {}} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /DEVANEIOS/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('4 / 9')).toBeTruthy();
    const progress = within(dialog).getByRole('progressbar');
    expect(progress.getAttribute('aria-valuenow')).toBe('4');
    expect(progress.getAttribute('aria-valuemax')).toBe('9');
  });

  it('selects one model color without changing saved yellow evidence', () => {
    const achievement: WordleAchievementStatus = {
      ...sampleAchievements[0]!,
      id: 'wordle_v2_tetromino_t',
      family: 'tetrominoes',
      name: 'Peça T',
      patternPreview: {
        patternId: 'tetromino_t',
        mask: ['###', '.#.'],
        colors: ['correct', 'present'],
        rotations: [0, 90, 180, 270],
      },
      matchEvidence: {
        patternId: 'tetromino_t',
        color: 'present',
        origin: [0, 0],
        rotation: 0,
        cells: [
          [0, 0],
          [0, 1],
          [0, 2],
          [1, 1],
        ],
        date: '2026-10-26',
        feedback: [
          ['present', 'present', 'present', 'absent', 'correct'],
          ['absent', 'present', 'absent', 'absent', 'correct'],
        ],
      },
    };
    render(
      <WordleAchievementsScreen
        achievements={[achievement]}
        onBack={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Peça T/ }));
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByRole('img', { name: /modelo.*verde/i }),
    ).toBeTruthy();
    expect(
      within(dialog).queryByRole('img', { name: /modelo.*amarelo/i }),
    ).toBeNull();
    fireEvent.change(within(dialog).getByLabelText('Cor do modelo'), {
      target: { value: 'present' },
    });
    expect(
      within(dialog).getByRole('img', { name: /modelo.*amarelo/i }),
    ).toBeTruthy();
    expect(
      within(dialog)
        .getAllByRole('heading')
        .map((heading) => heading.textContent),
    ).toEqual(['Peça T', 'Seu desenho', 'Como desenhar']);
    const evidence = within(dialog).getByRole('img', {
      name: /sua descoberta.*amarelo/i,
    });
    expect(evidence.querySelectorAll('[data-matched="true"]')).toHaveLength(4);
    expect(evidence.querySelectorAll('[data-color="correct"]')).toHaveLength(2);
  });

  it('renders six-column pattern previews and saved evidence', () => {
    const achievement: WordleAchievementStatus = {
      ...sampleAchievements[0]!,
      id: 'wordle_v2_pattern_triangle_6',
      name: 'Triângulo de base 6',
      patternPreview: {
        patternId: 'triangle_6',
        mask: ['..##..', '.####.', '######'],
        colors: ['correct', 'present'],
        rotations: [0],
      },
      matchEvidence: {
        patternId: 'triangle_6',
        color: 'correct',
        origin: [0, 0],
        rotation: 0,
        cells: [
          [0, 2],
          [0, 3],
          [1, 1],
          [1, 2],
          [1, 3],
          [1, 4],
          [2, 0],
          [2, 1],
          [2, 2],
          [2, 3],
          [2, 4],
          [2, 5],
        ],
        date: '2026-10-28',
        feedback: [
          ['absent', 'absent', 'correct', 'correct', 'absent', 'absent'],
          ['absent', 'correct', 'correct', 'correct', 'correct', 'absent'],
          Array(6).fill('correct'),
        ],
      },
    };
    render(
      <WordleAchievementsScreen
        achievements={[achievement]}
        onBack={() => {}}
      />,
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Triângulo de base 6/ }),
    );
    const dialog = screen.getByRole('dialog');
    const previews = within(dialog).getAllByRole('img', { name: /modelo/i });
    expect(previews).toHaveLength(1);
    expect(
      previews.every((preview) =>
        preview.getAttribute('style')?.includes('repeat(6, 1.25rem'),
      ),
    ).toBe(true);
    const evidence = within(dialog).getByRole('img', {
      name: /sua descoberta.*verde/i,
    });
    expect(evidence.getAttribute('style')).toContain('repeat(6, 1.5rem');
  });

  it('renders an empty state when no achievements exist', () => {
    render(<WordleAchievementsScreen achievements={[]} onBack={() => {}} />);

    expect(screen.getByRole('heading', { name: /conquistas/i })).toBeTruthy();
    expect(
      screen.getByText(/nenhuma conquista disponível no momento/i),
    ).toBeTruthy();
  });

  it('renders a preserved retired achievement in the legacy family', () => {
    const retired: WordleAchievementStatus = {
      ...sampleAchievements[0]!,
      id: 'retired-wordle',
      family: 'wordle',
      name: 'Conquista antiga',
      description: 'Conquistada antes da mudança global.',
      unlockedAt: '2026-10-01T12:00:00.000Z',
    };
    const { container } = render(
      <WordleAchievementsScreen achievements={[retired]} onBack={() => {}} />,
    );

    expect(
      container.querySelector('section[data-family="wordle"]'),
    ).toBeTruthy();
    expect(screen.getByText('Conquista antiga')).toBeTruthy();
  });

  it('renders hand gestures separately from shapes', () => {
    const shape = {
      ...sampleAchievements[0]!,
      id: 'wordle_v2_pattern_heart',
      family: 'shapes',
      name: 'Coração',
    };
    const gesture = {
      ...shape,
      id: 'wordle_v2_pattern_metal_horns',
      family: 'gestures',
      name: 'Chifres do metal',
    };

    render(
      <WordleAchievementsScreen
        achievements={[gesture, shape]}
        onBack={() => {}}
      />,
    );

    const families = screen.getAllByRole('heading', {
      name: /^(Formas|Gestos)$/,
    });
    expect(families.map((heading) => heading.textContent)).toEqual([
      'Formas',
      'Gestos',
    ]);
    const gestures = screen
      .getByRole('heading', { name: 'Gestos' })
      .closest('section')!;
    expect(within(gestures).getByText('Chifres do metal')).toBeTruthy();
  });

  it('keeps statistics out of the album and shows only badge names and states', () => {
    const { container } = render(
      <WordleAchievementsScreen
        achievements={sampleAchievements}
        stats={sampleStats}
        onBack={() => {}}
      />,
    );
    expect(container.querySelector('[data-stat]')).toBeNull();
    expect(screen.getByText('1 de 4 desbloqueadas')).toBeTruthy();
    expect(screen.getByText('Conquista secreta')).toBeTruthy();
    expect(screen.queryByText('7 / 10')).toBeNull();
    expect(screen.queryByText('35.5% do servidor')).toBeNull();
  });

  it('combines name, family and rarity filters without changing total progress', () => {
    render(
      <WordleAchievementsScreen
        achievements={sampleAchievements}
        onBack={() => {}}
      />,
    );
    fireEvent.change(screen.getByLabelText('Família'), {
      target: { value: 'wins' },
    });
    fireEvent.change(screen.getByLabelText('Raridade'), {
      target: { value: 'rare' },
    });
    fireEvent.change(screen.getByLabelText('Buscar por nome'), {
      target: { value: 'dez' },
    });
    expect(screen.getByText('Dez palavras')).toBeTruthy();
    expect(screen.queryByText('Primeira palavra')).toBeNull();
    expect(screen.getByText('1 de 4 desbloqueadas')).toBeTruthy();
    expect(screen.getByText('1/2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(screen.getByText('Primeira palavra')).toBeTruthy();
  });

  it('does not match the concealed name of a locked secret', () => {
    render(
      <WordleAchievementsScreen
        achievements={[{ ...sampleAchievements[3]!, name: 'Segredo vazado' }]}
        onBack={() => {}}
      />,
    );
    fireEvent.change(screen.getByLabelText('Buscar por nome'), {
      target: { value: 'vazado' },
    });
    expect(screen.queryByText('Conquista secreta')).toBeNull();
    expect(screen.getByText(/nenhuma conquista encontrada/i)).toBeTruthy();
  });

  it('shows real statistics separately and does not substitute zeros for missing data', () => {
    const { container, rerender } = render(<WordleStatsPanel stats={null} />);
    expect(container.querySelector('[data-stat]')).toBeNull();
    expect(screen.getByRole('status')).toBeTruthy();
    rerender(<WordleStatsPanel stats={sampleStats} />);
    expect(
      within(container.querySelector('[data-stat="played"]')!).getByText('20'),
    ).toBeTruthy();
    expect(
      container.querySelectorAll('[data-distribution-bucket]'),
    ).toHaveLength(8);
  });

  it('filters achievements by todas, desbloqueadas, and bloqueadas', () => {
    render(
      <WordleAchievementsScreen
        achievements={sampleAchievements}
        stats={sampleStats}
        onBack={() => {}}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Desbloqueadas' }));
    expect(screen.getByText('Primeira palavra')).toBeTruthy();
    expect(screen.queryByText('Dez palavras')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Bloqueadas' }));
    expect(screen.queryByText('Primeira palavra')).toBeNull();
    expect(screen.getByText('Dez palavras')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Todas' }));
    expect(screen.getByText('Primeira palavra')).toBeTruthy();
    expect(screen.getByText('Dez palavras')).toBeTruthy();
  });

  it('opens and closes the achievement detail sheet on click and Escape', () => {
    render(
      <WordleAchievementsScreen
        achievements={sampleAchievements}
        stats={sampleStats}
        onBack={() => {}}
      />,
    );

    fireEvent.click(screen.getByText('Dez palavras'));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeTruthy();
    expect(within(dialog).getByText('Detalhes da conquista')).toBeTruthy();
    expect(within(dialog).getByText('7 / 10')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByText('Primeira palavra'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: /fechar detalhes da conquista/i }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('invokes onBack when the back button is clicked', () => {
    const onBack = mock(() => {});
    render(
      <WordleAchievementsScreen
        achievements={sampleAchievements}
        onBack={onBack}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /voltar/i }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
