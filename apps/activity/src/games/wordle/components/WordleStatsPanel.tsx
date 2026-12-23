import { MenuPanel } from '@/games/shared/shell';
import type { WordlePlayerStats } from '@marquinhos/contracts/wordle';
import { useTranslation } from 'react-i18next';

/** Displays the recorded stats; null remains an explicit loading state. */
export function WordleStatsPanel({
  stats,
}: {
  stats: WordlePlayerStats | null;
}) {
  const { t } = useTranslation('wordle');
  if (!stats)
    return (
      <MenuPanel className="max-w-2xl p-4">
        <p role="status" className="text-sm text-marquinhos-text-dim">
          {t('statsLoading')}
        </p>
      </MenuPanel>
    );
  const resolvedStats = stats;
  const maxDistribution = Math.max(1, ...stats.distribution);
  const distributionBuckets = [
    '0',
    '1',
    '2',
    '3',
    '4',
    '5',
    '6',
    t('distributionBucket7Plus'),
  ];
  return (
    <MenuPanel className="max-w-2xl p-4 sm:p-5">
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <div
            data-stat="played"
            className="notch-4 flex flex-col items-center border border-marquinhos-border bg-black/25 px-2.5 py-2 text-center"
          >
            <span className="font-pixel text-sm text-marquinhos-text">
              {resolvedStats.played}
            </span>
            <span className="mt-1 text-[10px] uppercase tracking-wider text-marquinhos-text-dim">
              {t('wordle:statsPlayed')}
            </span>
          </div>
          <div
            data-stat="wins"
            className="notch-4 flex flex-col items-center border border-marquinhos-border bg-black/25 px-2.5 py-2 text-center"
          >
            <span className="font-pixel text-sm text-marquinhos-text">
              {resolvedStats.wins}
            </span>
            <span className="mt-1 text-[10px] uppercase tracking-wider text-marquinhos-text-dim">
              {t('wordle:statsWins')}
            </span>
          </div>
          <div
            data-stat="winRate"
            className="notch-4 flex flex-col items-center border border-marquinhos-border bg-black/25 px-2.5 py-2 text-center"
          >
            <span className="font-pixel text-sm text-marquinhos-accent">
              {resolvedStats.winRate}%
            </span>
            <span className="mt-1 text-[10px] uppercase tracking-wider text-marquinhos-text-dim">
              {t('wordle:statsWinRate')}
            </span>
          </div>
          <div
            data-stat="currentStreak"
            className="notch-4 flex flex-col items-center border border-marquinhos-border bg-black/25 px-2.5 py-2 text-center"
          >
            <span className="font-pixel text-sm text-marquinhos-green">
              {resolvedStats.currentStreak}
            </span>
            <span className="mt-1 text-[10px] uppercase tracking-wider text-marquinhos-text-dim">
              {t('wordle:statsCurrentStreak')}
            </span>
          </div>
          <div
            data-stat="bestStreak"
            className="notch-4 col-span-2 flex flex-col items-center border border-marquinhos-border bg-black/25 px-2.5 py-2 text-center sm:col-span-1"
          >
            <span className="font-pixel text-sm text-marquinhos-blue">
              {resolvedStats.bestStreak}
            </span>
            <span className="mt-1 text-[10px] uppercase tracking-wider text-marquinhos-text-dim">
              {t('wordle:statsBestStreak')}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-marquinhos-text-dim">
            {t('wordle:distributionTitle')}
          </span>
          <div className="flex flex-col gap-1">
            {distributionBuckets.map((bucketLabel, index) => {
              const count = resolvedStats.distribution[index] ?? 0;
              const widthPercent =
                count > 0
                  ? Math.max(8, Math.round((count / maxDistribution) * 100))
                  : 0;
              return (
                <div
                  key={bucketLabel}
                  data-distribution-bucket={bucketLabel}
                  className="flex items-center gap-2 text-xs"
                >
                  <span className="w-6 shrink-0 text-right font-mono text-marquinhos-text-dim">
                    {bucketLabel}
                  </span>
                  <div className="h-4 flex-1 overflow-hidden rounded bg-black/35">
                    <div
                      data-bar=""
                      className="h-full rounded bg-marquinhos-accent/70 transition-all"
                      style={{ width: `${widthPercent}%` }}
                    />
                  </div>
                  <span className="w-7 shrink-0 text-right font-mono text-marquinhos-text">
                    {count}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </MenuPanel>
  );
}
