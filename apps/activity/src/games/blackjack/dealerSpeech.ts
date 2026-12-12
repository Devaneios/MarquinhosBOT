import type games from '@/i18n/locales/pt-BR/games.json';
import type { BlackjackState } from '@marquinhos/contracts/activity/games/blackjack';
import { handValue } from '@marquinhos/domain/games/casino/blackjack';

export type Cue = keyof typeof games.blackjack.speech;

/** Draw each line once per cycle, avoiding repeats even across cycles. */
export function createPicker() {
  const bags = new Map<Cue, { remaining: string[]; last?: string }>();
  return (cue: Cue, lines: string[]) => {
    const bag = bags.get(cue) ?? { remaining: [] };
    if (!bag.remaining.length) bag.remaining = [...lines];
    const choices = bag.remaining.filter((line) => line !== bag.last);
    const line =
      choices[Math.floor(Math.random() * choices.length)] ?? bag.remaining[0]!;
    bag.remaining.splice(bag.remaining.indexOf(line), 1);
    bag.last = line;
    bags.set(cue, bag);
    return line;
  };
}

/** Only react to cards in a confirmed public snapshot. */
export function outcome(next: Pick<BlackjackState, 'hands' | 'dealer'>): Cue {
  const { hands, dealer } = next;
  const first = hands[0]!;
  if (hands.length === 2) {
    if (hands[1]!.result !== first.result) return 'splitMixed';
    if (first.result === 'win') return 'splitWin';
    if (first.result === 'loss') return 'splitLoss';
    return 'push';
  }
  const player = handValue(first.cards).total;
  const bank = handValue(dealer).total;
  if (first.result === 'natural') return 'natural';
  if (bank === 21 && dealer.length === 2)
    return first.result === 'push' ? 'bothNatural' : 'dealerNatural';
  if (player > 21) return 'bust';
  if (bank > 21) return 'dealerBust';
  if (first.result === 'win' && player === 21) return 'twentyOne';
  return first.result!;
}

// In translation order, so a wink or a joke can override the usual reaction.
export const expressions = {
  welcome: ['smile', 'joy', 'smile', 'wink'],
  resume: ['wink', 'curious', 'joy', 'smile'],
  chip: ['curious', 'wink', 'side', 'poker'],
  deal: ['smile', 'joy', 'side', 'smile', 'curious'],
  hit: ['smile', 'wink', 'curious', 'joy'],
  dealerDraw: ['curious', 'poker', 'side', 'smile'],
  stand: ['poker', 'smile', 'poker', 'side'],
  double: ['surprise', 'poker', 'wink', 'smile'],
  split: ['surprise', 'side', 'smile', 'wink'],
  next: ['smile', 'side', 'curious', 'smile'],
  twentyOne: ['stars', 'joy', 'surprise', 'stars'],
  natural: ['stars', 'joy', 'wink', 'stars', 'surprise'],
  dealerNatural: ['oops', 'surprise', 'wink', 'side'],
  bothNatural: ['surprise', 'joy', 'stars', 'surprise'],
  bust: ['worried', 'oops', 'worried', 'surprise'],
  dealerBust: ['oops', 'surprise', 'oops', 'worried'],
  win: ['joy', 'joy', 'wink', 'surprise', 'smile'],
  loss: ['poker', 'side', 'poker', 'smile'],
  push: ['smile', 'poker', 'wink', 'smile'],
  splitWin: ['stars', 'joy', 'stars', 'joy'],
  splitLoss: ['poker', 'side', 'poker', 'side'],
  splitMixed: ['curious', 'surprise', 'side', 'curious'],
  low: ['worried', 'poker', 'oops', 'worried'],
  empty: ['poker', 'worried', 'worried', 'poker'],
  rejected: ['surprise', 'worried', 'curious', 'oops'],
  idle: [
    'curious',
    'wink',
    'surprise',
    'curious',
    'poker',
    'side',
    'sleepy',
    'wink',
    'smile',
    'curious',
    'surprise',
    'oops',
  ],
  thinking: [
    'smile',
    'poker',
    'wink',
    'curious',
    'joy',
    'sleepy',
    'side',
    'smile',
  ],
} as const satisfies Record<Cue, readonly string[]>;
