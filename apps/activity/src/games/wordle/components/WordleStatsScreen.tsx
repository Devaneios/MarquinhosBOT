import { MenuScreen } from '@/games/shared/shell';
import type { WordlePlayerStats } from '@marquinhos/contracts/wordle';
import { WordleStatsPanel } from './WordleStatsPanel';

/** Dedicated stats navigation, sharing its contents with the completed board. */
export function WordleStatsScreen({
  stats,
  onBack,
}: {
  stats: WordlePlayerStats | null;
  onBack: () => void;
}) {
  return (
    <MenuScreen
      titleKey="wordle.name"
      titleNs="games"
      headingKey="statsTitle"
      headingNs="wordle"
      onBack={onBack}
    >
      <WordleStatsPanel stats={stats} />
    </MenuScreen>
  );
}
