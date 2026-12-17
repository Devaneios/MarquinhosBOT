export interface RoulettePlayer {
  userId: string;
  username: string;
  alive: boolean;
  survived: number;
}

export interface RouletteState {
  chambers: boolean[];
  currentChamber: number;
  totalChambers: number;
  bullets: number;
  survived: number;
  spinsUsed?: number;
  gameOver: boolean;
  result: 'survived' | 'dead' | null;
  players: RoulettePlayer[];
  currentPlayerIndex: number;
  mode: 'solo' | 'multiplayer';
}

export type RouletteAction =
  { type: 'pull_trigger' } | { type: 'spin_chamber' };

export const ROULETTE_CHAMBER_COUNT = 6;

export function getRouletteBulletCount(randomValue: number): number {
  return Math.floor(randomValue * 2) + 1;
}

export function createRouletteChambers(
  totalChambers: number,
  bulletPositions: number[],
): boolean[] {
  const chambers = new Array(totalChambers).fill(false) as boolean[];
  for (const position of bulletPositions) {
    if (position >= 0 && position < totalChambers) chambers[position] = true;
  }
  return chambers;
}

export interface RouletteRewardBonus {
  rank: number;
  xpBonus: number;
  won: boolean;
}

export function createRouletteState(
  players: Array<Pick<RoulettePlayer, 'userId' | 'username'>>,
  bullets: number,
  chambers: boolean[],
): RouletteState {
  return {
    chambers: [...chambers],
    currentChamber: 0,
    totalChambers: chambers.length,
    bullets,
    survived: 0,
    gameOver: false,
    result: null,
    players: players.map((player) => ({ ...player, alive: true, survived: 0 })),
    spinsUsed: 0,
    currentPlayerIndex: 0,
    mode: players.length > 1 ? 'multiplayer' : 'solo',
  };
}

function nextAlivePlayerIndex(
  players: readonly RoulettePlayer[],
  fromIndex: number,
): number {
  for (let offset = 1; offset <= players.length; offset += 1) {
    const idx = (fromIndex + offset) % players.length;
    if (players[idx]?.alive) return idx;
  }
  return fromIndex;
}

export function applyRouletteAction(
  state: RouletteState,
  userId: string,
  action: RouletteAction,
  spunChambers?: boolean[],
): { state: RouletteState; error?: 'not-your-turn' } {
  if (state.gameOver) return { state };
  if (state.mode === 'solo') {
    if (state.players[0]?.userId !== userId) {
      return { state, error: 'not-your-turn' };
    }
  } else if (state.players[state.currentPlayerIndex]?.userId !== userId) {
    return { state, error: 'not-your-turn' };
  }

  if (action.type === 'spin_chamber') {
    if (!spunChambers || spunChambers.length !== state.totalChambers) {
      return { state };
    }
    if (state.mode === 'solo') {
      const spinsUsed = state.spinsUsed ?? 0;
      if (spinsUsed >= 1) {
        return { state };
      }
      const nextSurvived = Math.max(0, state.survived - 1);
      const players = state.players.map((player, index) =>
        index === 0 ? { ...player, survived: nextSurvived } : { ...player },
      );
      return {
        state: {
          ...state,
          chambers: [...spunChambers],
          currentChamber: 0,
          survived: nextSurvived,
          spinsUsed: spinsUsed + 1,
          players,
        },
      };
    }

    return {
      state: {
        ...state,
        chambers: [...spunChambers],
        currentChamber: 0,
      },
    };
  }

  const playerIndex = state.mode === 'solo' ? 0 : state.currentPlayerIndex;
  const players = state.players.map((player) => ({ ...player }));
  const player = players[playerIndex];
  if (!player) return { state };

  if (state.chambers[state.currentChamber]) {
    player.alive = false;
    if (state.mode === 'solo') {
      return {
        state: {
          ...state,
          players,
          gameOver: true,
          result: 'dead',
        },
      };
    }
    const aliveCount = players.filter((candidate) => candidate.alive).length;
    const gameOver = aliveCount <= 1;
    const currentChamber = (state.currentChamber + 1) % state.totalChambers;
    return {
      state: {
        ...state,
        players,
        currentChamber: gameOver ? state.currentChamber : currentChamber,
        currentPlayerIndex: gameOver
          ? state.currentPlayerIndex
          : nextAlivePlayerIndex(players, state.currentPlayerIndex),
        gameOver,
        result: null,
      },
    };
  }

  player.survived += 1;
  const survived = state.survived + 1;
  const currentChamber = (state.currentChamber + 1) % state.totalChambers;
  const gameOver = state.mode === 'solo' && currentChamber === 0;

  return {
    state: {
      ...state,
      players,
      survived,
      currentChamber,
      currentPlayerIndex:
        state.mode === 'multiplayer'
          ? nextAlivePlayerIndex(players, state.currentPlayerIndex)
          : state.currentPlayerIndex,
      gameOver,
      result: gameOver ? 'survived' : null,
    },
  };
}

export function getRouletteScores(
  state: RouletteState,
): Record<string, number> {
  if (state.mode === 'solo') {
    return {
      [state.players[0]?.userId ?? '']:
        state.survived * 10 + (state.result === 'survived' ? 100 : 0),
    };
  }

  return Object.fromEntries(
    state.players.map((player) => [
      player.userId,
      player.survived * 15 + (player.alive ? 50 : 0),
    ]),
  );
}

export function getRouletteRewardBonuses(
  state: RouletteState,
): Record<string, RouletteRewardBonus> {
  if (state.mode === 'solo') {
    const player = state.players[0];
    return player
      ? {
          [player.userId]: {
            rank: 1,
            xpBonus:
              state.survived * 3 + (state.result === 'survived' ? 30 : 0),
            won: state.result === 'survived',
          },
        }
      : {};
  }

  const ranked = [...state.players].sort((a, b) => {
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    return b.survived - a.survived;
  });
  const rankByUserId = new Map(
    ranked.map((player, index) => [player.userId, index + 1]),
  );
  const survivors = state.players.filter((player) => player.alive);
  return Object.fromEntries(
    state.players.map((player) => [
      player.userId,
      player.alive
        ? {
            rank: rankByUserId.get(player.userId) ?? 1,
            xpBonus: player.survived * 5 + (survivors.length === 1 ? 40 : 0),
            won: true,
          }
        : {
            rank: rankByUserId.get(player.userId) ?? state.players.length,
            xpBonus: player.survived * 2,
            won: false,
          },
    ]),
  );
}
