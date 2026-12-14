import {
  cardSchema,
  chipSchema,
  stateSchema,
  type BlackjackAction,
  type BlackjackState,
} from '@marquinhos/contracts/activity/games/blackjack';
import {
  determineWinner,
  handValue,
} from '@marquinhos/domain/games/casino/blackjack';
import { randomInt } from 'node:crypto';
import { z } from 'zod';

export const tableSchema = stateSchema
  .omit({ coins: true, allowed: true })
  .extend({ deck: z.array(cardSchema) });
type Table = z.infer<typeof tableSchema>;

export function emptyTable(): Table {
  return {
    baseBet: 5,
    version: 0,
    deck: [],
    dealer: [],
    hands: [],
    active: null,
    history: [],
    stats: {
      rounds: 0,
      wins: 0,
      naturals: 0,
      splitWins: 0,
      best: 0,
      staked: 0,
      paid: 0,
    },
  };
}
function shuffled() {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  return deck;
}
function total(cards: number[]) {
  return handValue(cards).total;
}
function moves(t: Table, coins: number) {
  const allowed: BlackjackState['allowed'] = [];
  if (t.active === null) return allowed;
  const { cards, bet } = t.hands[t.active]!;
  allowed.push('hit', 'stand');
  if (cards.length === 2 && coins >= bet) {
    allowed.push('double');
    if (t.hands.length === 1 && cards[0]! % 13 === cards[1]! % 13)
      allowed.push('split');
  }
  return allowed;
}
/** Never expose the draw pile or the hole card of an unsettled round. */
export function view(t: Table, coins: number): BlackjackState {
  const { version, active, hands, history, stats } = t;
  return {
    baseBet: t.baseBet,
    version,
    active,
    hands,
    history,
    stats,
    coins,
    allowed: moves(t, coins),
    dealer: active === null ? t.dealer : t.dealer.slice(0, 1),
  };
}
function settle(t: Table) {
  const split = t.hands.length === 2;
  const natural =
    !split && t.hands[0]!.cards.length === 2 && total(t.hands[0]!.cards) === 21;
  const dealerNatural = t.dealer.length === 2 && total(t.dealer) === 21;
  if (!natural && t.hands.some((h) => total(h.cards) <= 21)) {
    while (total(t.dealer) < 17) t.dealer.push(t.deck.pop()!);
  }
  let paid = 0,
    stake = 0;
  const results = t.hands.map((h) => {
    const score = total(h.cards);
    const outcome = determineWinner(score, total(t.dealer));
    const result = natural
      ? dealerNatural
        ? 'push'
        : 'natural'
      : dealerNatural || score > 21 || outcome === 'lose'
        ? 'loss'
        : outcome;
    h.result = result;
    stake += h.bet;
    paid += Math.ceil(
      h.bet * { win: 2, push: 1, natural: 2.5, loss: 0 }[result],
    );
    return result;
  });
  t.active = null;
  t.deck = [];
  t.history = [{ stake, paid, results }, ...t.history].slice(0, 5);
  const stats = t.stats;
  stats.rounds++;
  stats.wins += Number(paid > stake);
  stats.naturals += Number(results.includes('natural'));
  stats.splitWins += Number(split && results.every((r) => r === 'win'));
  stats.best = Math.max(stats.best, paid - stake);
  stats.staked += stake;
  stats.paid += paid;
  return paid;
}
/** Mutates a locked snapshot once. Returns the new wallet balance, or null for an illegal move. */
export function advance(
  t: Table,
  coins: number,
  action: BlackjackAction,
  makeDeck = shuffled,
): number | null {
  if (action.version !== t.version) return null;
  if (action.kind === 'deal') {
    if (
      t.active !== null ||
      coins < action.bet ||
      !chipSchema.safeParse(action.bet).success
    )
      return null;
    t.baseBet = action.bet;
    t.deck = makeDeck();
    const first = t.deck.pop()!,
      up = t.deck.pop()!;
    t.hands = [
      { cards: [first, t.deck.pop()!], bet: action.bet, result: null },
    ];
    t.dealer = [up, t.deck.pop()!];
    t.active = 0;
    coins -= action.bet;
    if (total(t.dealer) === 21 || total(t.hands[0]!.cards) === 21)
      coins += settle(t);
  } else {
    if (t.active === null || !moves(t, coins).includes(action.kind))
      return null;
    const hand = t.hands[t.active]!;
    if (action.kind === 'split') {
      coins -= hand.bet;
      const other = hand.cards.pop()!;
      hand.cards.push(t.deck.pop()!);
      t.hands.push({
        cards: [other, t.deck.pop()!],
        bet: hand.bet,
        result: null,
      });
      if (other % 13 === 0) t.active = 2;
    } else {
      if (action.kind === 'double') {
        coins -= hand.bet;
        hand.bet *= 2;
      }
      if (action.kind !== 'stand') hand.cards.push(t.deck.pop()!);
      if (action.kind !== 'hit' || total(hand.cards) >= 21) t.active++;
    }
    while (t.active < t.hands.length && total(t.hands[t.active]!.cards) >= 21)
      t.active++;
    if (t.active >= t.hands.length) coins += settle(t);
  }
  t.version++;
  return coins;
}
