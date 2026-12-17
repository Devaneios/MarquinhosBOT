import { describe, expect, it } from 'bun:test';
import {
  reduceCardTableView,
  type CardTableViewState,
} from './useCardTableView';

const initialState: CardTableViewState = {
  view: null,
  mySeatIndex: null,
  ruleset: null,
  rejection: null,
  selectedCardId: null,
  scoreboard: null,
  restartStatus: null,
  restartRequested: false,
  disconnected: null,
  timedOut: null,
};

const tableView = {
  seats: [],
  hands: {},
  table: [],
  currentSeat: 0,
  legalMoves: [{ move: 'play_card', args: { cardId: 'card-1' } }],
  handOver: false,
};

describe('reduceCardTableView', () => {
  it('preserves a selected card while it remains playable after a broadcast', () => {
    const selected = reduceCardTableView(initialState, {
      type: 'select-card',
      cardId: 'card-1',
    });

    const next = reduceCardTableView(selected, {
      type: 'server-message',
      message: { type: 'state', payload: tableView },
    });

    expect(next.selectedCardId).toBe('card-1');
    expect(next.view?.legalMoves).toEqual(tableView.legalMoves);
  });

  it('clears a selected card when a broadcast makes it unplayable', () => {
    const selected = reduceCardTableView(initialState, {
      type: 'select-card',
      cardId: 'card-1',
    });

    const next = reduceCardTableView(selected, {
      type: 'server-message',
      message: {
        type: 'state',
        payload: { ...tableView, legalMoves: [] },
      },
    });

    expect(next.selectedCardId).toBeNull();
  });

  it('clears rejection and turn timeout after receiving a fresh state', () => {
    const stale = {
      ...initialState,
      rejection: 'Not your turn',
      timedOut: 'player-1',
    };

    const next = reduceCardTableView(stale, {
      type: 'server-message',
      message: { type: 'state', payload: tableView },
    });

    expect(next.rejection).toBeNull();
    expect(next.timedOut).toBeNull();
  });

  it('clears match-over overlay state when a fresh state arrives on rematch', () => {
    const ended = reduceCardTableView(initialState, {
      type: 'server-message',
      message: {
        type: 'match_over',
        payload: {
          scoreboard: [{ userId: 'p1', position: 1, points: 12 }],
        },
      },
    });
    const voted = reduceCardTableView(
      reduceCardTableView(ended, { type: 'request-restart' }),
      {
        type: 'server-message',
        message: {
          type: 'restart_status',
          payload: { votes: 1, required: 2 },
        },
      },
    );

    const restarted = reduceCardTableView(voted, {
      type: 'server-message',
      message: { type: 'state', payload: tableView },
    });

    expect(restarted.scoreboard).toBeNull();
    expect(restarted.restartStatus).toBeNull();
    expect(restarted.restartRequested).toBe(false);
  });
});
