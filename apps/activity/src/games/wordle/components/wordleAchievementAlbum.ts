import type { WordleAchievementStatus } from '@marquinhos/contracts/wordle';
import { WORDLE_ACHIEVEMENT_CATALOG } from '@marquinhos/domain/games/wordle/achievements/catalog';

export const RARITY_CLASSES: Record<WordleAchievementStatus['rarity'], string> =
  {
    common: 'border-marquinhos-border bg-white/8 text-marquinhos-text-dim',
    rare: 'border-marquinhos-blue/45 bg-marquinhos-blue/15 text-marquinhos-blue',
    epic: 'border-marquinhos-danger/45 bg-marquinhos-danger/15 text-marquinhos-danger',
    legendary:
      'border-marquinhos-accent/50 bg-marquinhos-accent/15 text-marquinhos-accent',
  };
const catalogOrder = new Map<string, number>(
  WORDLE_ACHIEVEMENT_CATALOG.map((item, index) => [item.id, index]),
);
const memberFamilies: Readonly<Record<string, string>> = {
  wordle_v2_letters_5: 'letters',
  wordle_v2_letters_all: 'letters',
  wordle_v2_digits_5: 'digits',
  wordle_v2_digits_all: 'digits',
  wordle_v2_tetrominoes_all: 'tetrominoes',
  wordle_v2_shapes_5: 'shapes',
  wordle_v2_shapes_all: 'shapes',
};

/** Keeps catalog progression independent of unlock status and filters. */
export function orderAlbum(
  items: WordleAchievementStatus[],
): WordleAchievementStatus[] {
  return [...items].sort((a, b) => {
    if (a.family === b.family && ['letters', 'digits'].includes(a.family)) {
      return a.name.localeCompare(b.name, 'pt-BR', { numeric: true });
    }
    return (
      (catalogOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
      (catalogOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER)
    );
  });
}

/** Presentation membership only; progress and target always come from the server status. */
export function collectionMembers(
  id: string,
  items: WordleAchievementStatus[],
): WordleAchievementStatus[] {
  const family = memberFamilies[id];
  return family
    ? orderAlbum(items.filter((item) => item.family === family))
    : [];
}
