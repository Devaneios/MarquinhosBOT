import { MenuPanel, MenuScreen } from '@/games/shared/shell';
import type {
  WordleAchievementStatus,
  WordlePlayerStats,
} from '@marquinhos/contracts/wordle';
import { WORDLE_ACHIEVEMENT_FAMILIES } from '@marquinhos/domain/games/wordle/achievements/families';
import { useEffect, useMemo, useState, ViewTransition } from 'react';
import { useTranslation } from 'react-i18next';
import type { WordleRewardsState } from '../api/wordleRewardsApi';
import { AchievementIcon } from './AchievementIcon';
import { orderAlbum } from './wordleAchievementAlbum';
import { WordleAchievementDetail } from './WordleAchievementDetail';
import { WordleRewardsEditor } from './WordleRewardsEditor';
import { WordleShowcaseEditor } from './WordleShowcaseEditor';

const FAMILY_ORDER: readonly string[] = [
  ...WORDLE_ACHIEVEMENT_FAMILIES,
  'wordle',
];
type AchievementFilter = 'all' | 'unlocked' | 'locked';

/** Personal album. Filters preserve full-collection progress and never search concealed names. */
export function WordleAchievementsScreen({
  achievements,
  onBack,
  showcase,
  rewards,
  onDetailOpenChange,
}: {
  achievements: WordleAchievementStatus[];
  stats?: WordlePlayerStats | null;
  onBack: () => void;
  onDetailOpenChange?: (open: boolean) => void;
  showcase?: {
    load: () => Promise<string[]>;
    save: (ids: string[]) => Promise<string[]>;
  };
  rewards?: {
    load: () => Promise<WordleRewardsState>;
    equip: (
      kind: 'title' | 'frame',
      id: string | null,
    ) => Promise<WordleRewardsState>;
  };
}) {
  const { t } = useTranslation(['wordle', 'common']);
  const [filter, setFilter] = useState<AchievementFilter>('all');
  const [familyFilter, setFamilyFilter] = useState('all');
  const [rarityFilter, setRarityFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const detailOpen = selectedId !== null;
  useEffect(() => {
    onDetailOpenChange?.(detailOpen);
    return () => onDetailOpenChange?.(false);
  }, [detailOpen, onDetailOpenChange]);
  const unlockedCount = achievements.filter(
    (item) => item.unlockedAt !== null,
  ).length;
  const families = useMemo(() => {
    const map = new Map<string, WordleAchievementStatus[]>();
    for (const item of orderAlbum(achievements)) {
      const family = item.family || 'wordle';
      const list = map.get(family) ?? [];
      list.push(item);
      map.set(family, list);
    }
    return [...map.entries()].sort(([a], [b]) => {
      const rank = (key: string) => {
        const index = FAMILY_ORDER.indexOf(key);
        return index < 0 ? FAMILY_ORDER.length : index;
      };
      return rank(a) - rank(b);
    });
  }, [achievements]);
  const groupedFamilies = families.flatMap(([family, fullFamily]) => {
    if (familyFilter !== 'all' && family !== familyFilter) return [];
    const items = fullFamily.filter((item) => {
      if (
        (filter === 'unlocked' && !item.unlockedAt) ||
        (filter === 'locked' && item.unlockedAt)
      )
        return false;
      if (rarityFilter !== 'all' && item.rarity !== rarityFilter) return false;
      const visibleName =
        item.hidden && !item.unlockedAt
          ? t('wordle:secretAchievementTitle')
          : item.name;
      return visibleName
        .toLocaleLowerCase('pt-BR')
        .includes(query.trim().toLocaleLowerCase('pt-BR'));
    });
    return items.length ? [{ family, fullFamily, items }] : [];
  });
  function clearFilters() {
    setFilter('all');
    setFamilyFilter('all');
    setRarityFilter('all');
    setQuery('');
  }
  const fieldClass =
    'notch-4 min-w-0 border border-marquinhos-border bg-[#1c1b1c] px-3 py-2 text-xs text-marquinhos-text';
  return (
    <MenuScreen
      titleKey="wordle.name"
      titleNs="games"
      headingKey="achievementsTitle"
      headingNs="wordle"
      onBack={onBack}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm leading-6 text-marquinhos-text-dim">
          {t('wordle:achievementsSubtitle')}
        </p>
        {achievements.length > 0 && (
          <div className="notch-4 border border-marquinhos-border bg-white/5 px-3 py-1 text-xs font-semibold tracking-wider text-marquinhos-accent">
            {t('wordle:achievementsProgress', {
              unlocked: unlockedCount,
              total: achievements.length,
            })}
          </div>
        )}
      </div>
      <ViewTransition name="game-panel">
        <div className="flex flex-col gap-4">
          {showcase && (
            <WordleShowcaseEditor achievements={achievements} {...showcase} />
          )}
          {rewards && <WordleRewardsEditor {...rewards} />}
          <MenuPanel className="w-full p-5 sm:p-6">
            {achievements.length === 0 ? (
              <p className="py-6 text-center text-sm text-marquinhos-text-dim">
                {t('wordle:achievementsEmpty')}
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1 text-xs text-marquinhos-text-dim">
                    {t('wordle:albumFamily')}
                    <select
                      className={fieldClass}
                      value={familyFilter}
                      onChange={(event) => setFamilyFilter(event.target.value)}
                    >
                      <option value="all">
                        {t('wordle:albumAllFamilies')}
                      </option>
                      {families.map(([family]) => (
                        <option key={family} value={family}>
                          {t(`wordle:families.${family}`, {
                            defaultValue: family,
                          })}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-marquinhos-text-dim">
                    {t('wordle:albumRarity')}
                    <select
                      className={fieldClass}
                      value={rarityFilter}
                      onChange={(event) => setRarityFilter(event.target.value)}
                    >
                      <option value="all">{t('wordle:filterAll')}</option>
                      {['common', 'rare', 'epic', 'legendary'].map((rarity) => (
                        <option key={rarity} value={rarity}>
                          {t(`wordle:rarity.${rarity}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="col-span-2 flex flex-col gap-1 text-xs text-marquinhos-text-dim">
                    {t('wordle:albumSearch')}
                    <input
                      type="search"
                      className={fieldClass}
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                    />
                  </label>
                </div>
                <div
                  role="group"
                  aria-label={t('wordle:albumState')}
                  className="flex flex-wrap gap-2"
                >
                  {(
                    ['all', 'unlocked', 'locked'] satisfies AchievementFilter[]
                  ).map((key) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={filter === key}
                      onClick={() => setFilter(key)}
                      className={`notch-4 border px-3 py-1 text-xs font-bold uppercase tracking-wider transition-colors ${filter === key ? 'border-marquinhos-accent bg-marquinhos-accent/20 text-marquinhos-accent' : 'border-marquinhos-border bg-black/25 text-marquinhos-text-dim hover:text-marquinhos-text'}`}
                    >
                      {t(
                        key === 'all'
                          ? 'wordle:filterAll'
                          : key === 'unlocked'
                            ? 'wordle:filterUnlocked'
                            : 'wordle:filterLocked',
                      )}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="px-2 py-1 text-xs text-marquinhos-accent"
                  >
                    {t('wordle:albumClearFilters')}
                  </button>
                </div>
                <p role="status" className="text-xs text-marquinhos-text-dim">
                  {t('wordle:albumResults', {
                    count: groupedFamilies.reduce(
                      (total, group) => total + group.items.length,
                      0,
                    ),
                  })}
                </p>
                {groupedFamilies.length === 0 ? (
                  <p className="py-6 text-center text-sm text-marquinhos-text-dim">
                    {t('wordle:achievementsFilterEmpty')}
                  </p>
                ) : (
                  groupedFamilies.map(({ family, fullFamily, items }) => (
                    <section
                      key={family}
                      data-family={family}
                      className="flex flex-col gap-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-marquinhos-border/60 pb-2">
                        <h3 className="font-pixel text-xs uppercase tracking-wider text-marquinhos-text">
                          {t(`wordle:families.${family}`, {
                            defaultValue: family,
                          })}
                        </h3>
                        <span className="rounded border border-marquinhos-border bg-black/30 px-2 py-0.5 text-[10px] font-bold text-marquinhos-text-dim">
                          {t('wordle:familyProgress', {
                            unlocked: fullFamily.filter(
                              (item) => item.unlockedAt !== null,
                            ).length,
                            total: fullFamily.length,
                          })}
                        </span>
                      </div>
                      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                        {items.map((achievement) => {
                          const unlocked = achievement.unlockedAt !== null;
                          const masked = achievement.hidden && !unlocked;
                          return (
                            <li
                              key={achievement.id}
                              data-unlocked={unlocked ? 'true' : 'false'}
                              data-hidden={
                                achievement.hidden ? 'true' : 'false'
                              }
                              className={`notch-6 border ${unlocked ? 'border-marquinhos-border bg-white/8' : 'border-marquinhos-border/60 bg-black/20'}`}
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedId(achievement.id)}
                                className="flex h-full w-full flex-col items-center gap-3 px-3 py-4 text-center"
                              >
                                <span
                                  aria-hidden="true"
                                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-marquinhos-border bg-black/30 text-2xl"
                                >
                                  <AchievementIcon
                                    icon={masked ? '❔' : achievement.icon}
                                    className={`h-16 w-16 ${!unlocked ? 'grayscale' : ''}`}
                                  />
                                </span>
                                <span className="min-w-0 max-w-full wrap-anywhere font-pixel text-xs leading-5 text-marquinhos-text">
                                  {masked
                                    ? t('wordle:secretAchievementTitle')
                                    : achievement.name}
                                </span>
                                <span
                                  className={`mt-auto text-[10px] font-bold ${unlocked ? 'text-marquinhos-green' : 'text-marquinhos-text-dim'}`}
                                >
                                  <span aria-hidden="true">
                                    {unlocked ? '✓ ' : '🔒 '}
                                  </span>
                                  {t(
                                    unlocked
                                      ? 'wordle:achievementUnlocked'
                                      : 'wordle:achievementLocked',
                                  )}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ))
                )}
              </div>
            )}
          </MenuPanel>
        </div>
      </ViewTransition>
      {selectedId && (
        <WordleAchievementDetail
          achievementId={selectedId}
          achievements={achievements}
          onClose={() => setSelectedId(null)}
        />
      )}
    </MenuScreen>
  );
}
