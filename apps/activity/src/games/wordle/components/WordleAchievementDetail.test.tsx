import '@/i18n';
import type { WordleAchievementStatus } from '@marquinhos/contracts/wordle';
import { WORDLE_ACHIEVEMENT_CATALOG } from '@marquinhos/domain/games/wordle/achievements/catalog';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, mock } from 'bun:test';
import { useState } from 'react';
import { WordleAchievementDetail } from './WordleAchievementDetail';
import { WordleAchievementsScreen } from './WordleAchievementsScreen';
import { collectionMembers, orderAlbum } from './wordleAchievementAlbum';

function status(
  id: string,
  override: Partial<WordleAchievementStatus> = {},
): WordleAchievementStatus {
  const definition = WORDLE_ACHIEVEMENT_CATALOG.find((item) => item.id === id);
  if (!definition) throw new Error(`Missing catalog entry ${id}`);
  return {
    id: definition.id,
    family: definition.family,
    name: definition.name,
    description: definition.description,
    icon: definition.icon,
    rarity: definition.rarity,
    rewardXp: 25,
    hidden: definition.hidden,
    unlockedAt: null,
    progress: null,
    holdersPercent: null,
    ...override,
  };
}

const drawing = status('wordle_v2_pattern_letter_a', {
  unlockedAt: '2026-12-06T12:00:00Z',
  patternPreview: {
    patternId: 'letter_a',
    mask: ['.#.', '#.#', '###'],
    variants: [['.##.', '#..#', '####']],
    colors: ['correct', 'present'],
    rotations: [0],
  },
});

describe('achievement detail and album invariants', () => {
  it('closes and releases the modal when a refresh removes the selected achievement', () => {
    const onClose = mock(() => {});
    const previousOverflow = document.body.style.overflow;
    function DetailOwner({ items }: { items: WordleAchievementStatus[] }) {
      const [open, setOpen] = useState(true);
      return open ? (
        <WordleAchievementDetail
          achievementId={drawing.id}
          achievements={items}
          onClose={() => {
            onClose();
            setOpen(false);
          }}
        />
      ) : null;
    }
    const view = render(<DetailOwner items={[drawing]} />);
    expect(document.body.style.overflow).toBe('hidden');
    view.rerender(<DetailOwner items={[]} />);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.body.style.overflow).toBe(previousOverflow);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('preserves a granted drawing without fabricating evidence and selects one model version', () => {
    render(
      <WordleAchievementDetail
        achievementId={drawing.id}
        achievements={[drawing]}
        onClose={() => {}}
      />,
    );
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText('O desenho desta conquista não está disponível'),
    ).toBeTruthy();
    expect(
      within(dialog).queryByRole('img', { name: /sua descoberta/i }),
    ).toBeNull();
    expect(
      within(dialog).getAllByRole('img', { name: /modelo/i }),
    ).toHaveLength(1);
    const model = within(dialog).getByRole('img', { name: /modelo/i });
    expect(model.querySelectorAll('[data-required="true"]')).toHaveLength(6);
    fireEvent.change(within(dialog).getByLabelText('Versão do modelo'), {
      target: { value: '1' },
    });
    expect(
      within(dialog)
        .getByRole('img', { name: /modelo/i })
        .querySelectorAll('[data-required="true"]'),
    ).toHaveLength(8);
    expect(within(dialog).getByText(/4 colunas × 3 linhas/)).toBeTruthy();
    expect(within(dialog).getByText(/Desbloqueada em/)).toBeTruthy();
  });

  it('contains Tab, suppresses board shortcuts, closes with Escape and restores album focus', () => {
    const onDetailOpenChange = mock(() => {});
    const backgroundKey = mock(() => {});
    render(
      <div onKeyDown={backgroundKey}>
        <WordleAchievementsScreen
          achievements={[drawing]}
          onBack={() => {}}
          onDetailOpenChange={onDetailOpenChange}
        />
      </div>,
    );
    const opener = screen.getByRole('button', { name: /Letra A/ });
    opener.focus();
    fireEvent.click(opener);
    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: 'a' });
    expect(backgroundKey).not.toHaveBeenCalled();
    const close = within(dialog).getByRole('button', {
      name: /fechar detalhes/i,
    });
    close.focus();
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(
      within(dialog).getByLabelText('Cor do modelo'),
    );
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(onDetailOpenChange).toHaveBeenLastCalledWith(false);
  });

  it('navigates a partial collection without stacking modals or changing the target', () => {
    const collection = status('wordle_v2_letters_5', {
      progress: { current: 1, target: 5 },
    });
    const other = status('wordle_v2_pattern_letter_b');
    render(
      <WordleAchievementDetail
        achievementId={collection.id}
        achievements={[collection, drawing, other]}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText('Alvo: 5 entre 2 disponíveis.')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuemax')).toBe(
      '5',
    );
    const member = screen.getByRole('button', { name: /Letra A/ });
    fireEvent.click(member);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Letra A' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar à coleção' }));
    expect(
      screen.getByRole('heading', { name: 'Primeiras letras' }),
    ).toBeTruthy();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: /Letra A/ }),
    );
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(
      '1',
    );
  });

  it('uses explicit collection membership and leaves unrelated achievements outside', () => {
    const letters = [drawing, status('wordle_v2_pattern_letter_b')];
    const digit = status('wordle_v2_pattern_digit_1');
    const shape = status('wordle_v2_pattern_heart');
    const piece = status('wordle_v2_pattern_tetromino_t');
    const items = [...letters, digit, shape, piece];
    for (const id of ['wordle_v2_letters_5', 'wordle_v2_letters_all'])
      expect(collectionMembers(id, items)).toEqual(letters);
    for (const id of ['wordle_v2_digits_5', 'wordle_v2_digits_all'])
      expect(collectionMembers(id, items)).toEqual([digit]);
    for (const id of ['wordle_v2_shapes_5', 'wordle_v2_shapes_all'])
      expect(collectionMembers(id, items)).toEqual([shape]);
    expect(collectionMembers('wordle_v2_tetrominoes_all', items)).toEqual([
      piece,
    ]);
    expect(collectionMembers(drawing.id, items)).toEqual([]);
  });

  it('keeps catalog order when unlocks change and milestones increase numerically', () => {
    const items = [
      'wordle_v2_wins_365',
      'wordle_v2_wins_10',
      'wordle_v2_wins_1',
      'wordle_v2_wins_50',
    ].map((id) => status(id));
    const expected = [
      'wordle_v2_wins_1',
      'wordle_v2_wins_10',
      'wordle_v2_wins_50',
      'wordle_v2_wins_365',
    ];
    expect(orderAlbum(items).map((item) => item.id)).toEqual(expected);
    expect(
      orderAlbum(
        items.map((item) => ({ ...item, unlockedAt: '2026-12-06' })),
      ).map((item) => item.id),
    ).toEqual(expected);
  });
});
