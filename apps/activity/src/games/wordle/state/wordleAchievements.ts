import type {
  WordleAchievementStatus,
  WordleAchievementUpdate,
  WordleUnlockedAchievement,
} from '@marquinhos/contracts/wordle';

interface WordleAchievementState {
  achievements: WordleAchievementStatus[];
  unlockedAchievements: WordleUnlockedAchievement[];
  hasUnlockedInSession: boolean;
  announcedIds: string[];
  hasOverview: boolean;
  baselineUnlockedIds: string[] | null;
}

type AchievementAction =
  | {
      type: 'init';
      overview: WordleAchievementUpdate['overview'] | undefined;
      syncOnly?: boolean;
    }
  | {
      type: 'guess';
      update: WordleAchievementUpdate | undefined;
      baseline?: string[];
    }
  | { type: 'refresh'; overview: WordleAchievementUpdate['overview'] }
  | { type: 'reset' }
  | { type: 'dismiss_current' | 'dismiss_all' };

function unlockedFromUpdate(
  update: WordleAchievementUpdate,
): WordleUnlockedAchievement[] {
  const statuses = new Map(
    update.overview.achievements.map((achievement) => [
      achievement.id,
      achievement,
    ]),
  );
  return update.unlockedIds.flatMap((id) => {
    const status = statuses.get(id);
    return status?.unlockedAt
      ? [{ ...status, unlockedAt: status.unlockedAt }]
      : [];
  });
}

export function wordleAchievementReducer(
  state: WordleAchievementState,
  action: AchievementAction,
): WordleAchievementState {
  switch (action.type) {
    case 'reset':
      return {
        achievements: [],
        unlockedAchievements: [],
        hasUnlockedInSession: false,
        announcedIds: [],
        hasOverview: false,
        baselineUnlockedIds: null,
      };
    case 'init':
      if (!action.overview) return state;
      if (
        state.baselineUnlockedIds !== null ||
        state.hasUnlockedInSession ||
        (action.syncOnly && state.hasOverview)
      )
        return wordleAchievementReducer(state, {
          type: 'refresh',
          overview: action.overview,
        });
      return {
        achievements: action.overview.achievements,
        unlockedAchievements: [],
        hasUnlockedInSession: false,
        announcedIds: [],
        hasOverview: true,
        baselineUnlockedIds: null,
      };
    case 'guess': {
      const baseline = state.baselineUnlockedIds ?? action.baseline ?? null;
      if (!action.update) {
        return baseline && !state.hasOverview
          ? { ...state, baselineUnlockedIds: baseline }
          : state;
      }
      const previous = new Map(
        state.achievements.map((item) => [item.id, item]),
      );
      const baselineSet =
        action.baseline !== undefined
          ? new Set(action.baseline)
          : !state.hasOverview && baseline
            ? new Set(baseline)
            : null;
      const inferred = action.update.overview.achievements
        .filter(
          (item) =>
            item.unlockedAt !== null &&
            (previous.get(item.id)?.unlockedAt === null ||
              (baselineSet !== null && !baselineSet.has(item.id))),
        )
        .map((item) => item.id);
      const unlocked = unlockedFromUpdate({
        ...action.update,
        unlockedIds: [...new Set([...action.update.unlockedIds, ...inferred])],
      });
      const pending = state.unlockedAchievements;
      const existing = new Set(state.announcedIds);
      const fresh = unlocked.filter((item) => !existing.has(item.id));
      return {
        achievements: action.update.overview.achievements,
        unlockedAchievements: [...pending, ...fresh],
        hasUnlockedInSession: state.hasUnlockedInSession || fresh.length > 0,
        announcedIds: [...state.announcedIds, ...fresh.map((item) => item.id)],
        hasOverview: true,
        baselineUnlockedIds: null,
      };
    }
    case 'refresh': {
      return wordleAchievementReducer(state, {
        type: 'guess',
        update: { overview: action.overview, unlockedIds: [] },
      });
    }
    case 'dismiss_current':
      return {
        ...state,
        unlockedAchievements: state.unlockedAchievements.slice(1),
      };
    case 'dismiss_all':
      return { ...state, unlockedAchievements: [] };
  }
}

export const initialWordleAchievementState: WordleAchievementState = {
  achievements: [],
  unlockedAchievements: [],
  hasUnlockedInSession: false,
  announcedIds: [],
  hasOverview: false,
  baselineUnlockedIds: null,
};
