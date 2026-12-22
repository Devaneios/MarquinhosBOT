import type { Room } from '@colyseus/sdk';
import type { GuessRow } from '@marquinhos/contracts/wordle';
import { computeFeedback } from '@marquinhos/domain/games/wordle/feedback';
import type { ActivityMessage } from './connection';

/** Local UI fixtures for the three hub games. No transport or persistent balance. */
export function previewRoom(
  game: string,
  deliver: (message: ActivityMessage) => void,
): Room {
  let closed = false;
  const guesses: GuessRow[] = [];
  let version = 0;
  const emit = (type: string, payload: unknown) =>
    queueMicrotask(() => {
      if (!closed) deliver({ type, payload });
    });
  function send(
    type: string,
    action: {
      guess?: string;
      requestId?: string;
      kind?: string;
      bet?: number;
    } = {},
  ) {
    if (type === 'wordle_sync')
      emit('init', {
        date: new Date().toISOString().slice(0, 10),
        wordLength: 5,
        guesses: [...guesses],
        attempts: guesses.length,
        solved: false,
      });
    if (type === 'guess' && action.guess) {
      const guess = action.guess.toLowerCase();
      const feedback = computeFeedback(guess, 'carta');
      guesses.push({ guess, feedback });
      emit('guess_result', {
        guess,
        feedback,
        guesses: [...guesses],
        wordLength: 5,
        attempts: guesses.length,
        solved: guess === 'carta',
        requestId: action.requestId,
      });
    }
    const bet = action.bet ?? 10;
    if (type === 'slots_sync' || type === 'slots_action') {
      const last =
        action.kind === 'spin'
          ? { reels: ['🍒', '🍋', '🍊'], bet, multiplier: 0 }
          : null;
      emit('slots_state', {
        version: version++,
        coins: 500,
        wins: 0,
        best: 0,
        spins: last ? 1 : 0,
        total: 0,
        finished: action.kind === 'stop',
        last,
        history: last ? [last] : [],
        wagered: last ? bet : 0,
        waitMs: 0,
      });
    }
    if (type === 'blackjack_sync' || type === 'blackjack_action') {
      const playing = action.kind === 'deal';
      emit('blackjack_state', {
        version: version++,
        coins: 500,
        baseBet: bet,
        dealer: playing ? [6] : [],
        hands: playing ? [{ cards: [5, 9], bet, result: null }] : [],
        active: playing ? 0 : null,
        allowed: playing ? ['hit', 'stand'] : [],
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
      });
    }
  }
  send(game + '_sync');
  const noop = () => undefined;
  return {
    roomId: 'preview',
    send,
    leave: async () => {
      closed = true;
    },
    onDrop: noop,
    onReconnect: noop,
    onLeave: noop,
    onError: noop,
  } as unknown as Room;
}
