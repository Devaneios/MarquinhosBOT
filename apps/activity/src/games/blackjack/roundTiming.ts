import type {
  BlackjackAction,
  BlackjackState,
} from '@marquinhos/contracts/activity/games/blackjack';

export interface Frame {
  table: BlackjackState;
  hidden: boolean;
  phase: 'dealing' | 'moving' | 'dealerTurn' | 'reaction';
  duration: number;
}

/** Present only confirmed cards. Keep settlement, history and achievements together until the reveal. */
export function roundFrames(
  before: BlackjackState,
  next: BlackjackState,
  action: BlackjackAction,
): Frame[] {
  const frames: Frame[] = [];
  const hands = next.hands.map((h) => ({ ...h, result: null }));
  const finished = next.active === null;
  const split = action.kind === 'split';
  const deal = action.kind === 'deal';
  const extra = deal
    ? action.bet
    : split || action.kind === 'double'
      ? before.hands[before.active!]!.bet
      : 0;
  const table: BlackjackState = {
    ...before,
    active: deal ? 0 : before.active,
    coins: before.coins - extra,
    hands,
    allowed: [],
    dealer: next.dealer.slice(0, 1),
  };
  function show(
    duration: number,
    phase: Frame['phase'],
    partial: Partial<BlackjackState>,
    hidden: boolean,
  ) {
    frames.push({ table: { ...table, ...partial }, duration, phase, hidden });
  }
  if (deal) {
    const first = [{ ...hands[0]!, cards: hands[0]!.cards.slice(0, 1) }];
    show(360, 'dealing', { hands: [], dealer: [] }, false);
    show(420, 'dealing', { hands: first, dealer: [] }, false);
    show(420, 'dealing', { hands: first }, false);
    show(420, 'dealing', {}, false);
    show(650, 'dealing', {}, true);
  } else {
    show(
      action.kind === 'stand' ? 1500 : 520,
      'moving',
      { hands: before.hands, coins: before.coins },
      true,
    );
    if (split) {
      const separated = hands.map((h) => ({
        ...h,
        cards: h.cards.slice(0, 1),
      }));
      show(440, 'moving', { hands: separated }, true);
      show(440, 'moving', { hands: [hands[0]!, separated[1]!] }, true);
    }
    if (action.kind !== 'stand') show(split ? 740 : 1180, 'moving', {}, true);
  }
  if (finished) {
    for (let count = 2; count <= next.dealer.length; count++) {
      show(
        count === next.dealer.length ? 1040 : 960,
        'dealerTurn',
        { dealer: next.dealer.slice(0, count) },
        false,
      );
    }
  }
  if (finished || (!deal && before.active !== next.active)) {
    frames.push({
      table: next,
      hidden: !finished,
      phase: 'reaction',
      duration: finished ? 1550 : 950,
    });
  }
  return frames;
}
