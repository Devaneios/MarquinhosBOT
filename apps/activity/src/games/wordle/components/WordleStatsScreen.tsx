import { MenuScreen } from '@/games/shared/shell';
import type {
  WordlePlayerStats,
  WordleTheme,
} from '@marquinhos/contracts/wordle';
import { WordleStatsPanel } from './WordleStatsPanel';

/** Dedicated stats navigation, sharing its contents with the completed board. */
export function WordleStatsScreen({
  appearance,
  stats,
  onBack,
}: {
  appearance: WordleTheme;
  stats: WordlePlayerStats | null;
  onBack: () => void;
}) {
  return (
    <div
      className={`flex min-h-0 flex-1 flex-col ${appearance === 'christmas' ? 'wordle-christmas-results' : ''}`}
    >
      <MenuScreen
        titleKey="wordle.name"
        titleNs="games"
        headingKey="statsTitle"
        headingNs="wordle"
        onBack={onBack}
      >
        <WordleStatsPanel stats={stats} />
      </MenuScreen>
    </div>
  );
}
