import type { ActivityMessage } from '@/platform/realtime/colyseus/connection';
import type {
  CardsServerMessage,
  DisconnectNotice,
  LegalMove,
  ScoreboardEntry,
  TableView,
} from '@marquinhos/contracts/activity/games/cards';
import { serverMessageSchema } from '@marquinhos/contracts/activity/games/cards';
import {
  parseMessage,
  type RestartStatus,
} from '@marquinhos/contracts/activity/protocol';
import { useCallback, useReducer } from 'react';

export interface CardTableViewState {
  view: TableView | null;
  mySeatIndex: number | null;
  ruleset: string | null;
  rejection: string | null;
  selectedCardId: string | null;
  scoreboard: ScoreboardEntry[] | null;
  restartStatus: RestartStatus | null;
  restartRequested: boolean;
  disconnected: DisconnectNotice | null;
  timedOut: string | null;
}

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

type CardTableViewAction =
  | { type: 'server-message'; message: CardsServerMessage }
  | { type: 'select-card'; cardId: string | null }
  | { type: 'request-restart' };

export function reduceCardTableView(
  state: CardTableViewState,
  action: CardTableViewAction,
): CardTableViewState {
  if (action.type === 'select-card')
    return { ...state, selectedCardId: action.cardId };
  if (action.type === 'request-restart')
    return { ...state, restartRequested: true };

  const message = action.message;
  switch (message.type) {
    case 'init':
      return {
        ...state,
        mySeatIndex: message.payload.seatIndex,
        ruleset: message.payload.ruleset ?? state.ruleset,
      };
    case 'state':
      return {
        ...state,
        view: message.payload,
        rejection: null,
        timedOut: null,
        scoreboard: null,
        restartStatus: null,
        restartRequested: false,
        // Preserve a selection across broadcasts only while it remains legal.
        selectedCardId:
          state.selectedCardId &&
          isPlayable(message.payload.legalMoves, state.selectedCardId)
            ? state.selectedCardId
            : null,
      };
    case 'move_rejected':
      return { ...state, rejection: message.payload.reason };
    case 'match_over':
      return { ...state, scoreboard: message.payload.scoreboard };
    case 'restart_status':
      return { ...state, restartStatus: message.payload };
    case 'opponent_disconnected':
      return { ...state, disconnected: message.payload };
    case 'opponent_reconnected':
      return { ...state, disconnected: null };
    case 'turn_timeout':
      return { ...state, timedOut: message.payload.userId };
    case 'round_over':
      return state;
  }
}

export function useCardTableView() {
  const [state, dispatch] = useReducer(reduceCardTableView, initialState);
  const onMessage = useCallback((raw: ActivityMessage) => {
    const message = parseMessage(serverMessageSchema, raw);
    if (message) dispatch({ type: 'server-message', message });
  }, []);

  return {
    ...state,
    onMessage,
    selectCard: (cardId: string | null) =>
      dispatch({ type: 'select-card', cardId }),
    requestRestart: () => dispatch({ type: 'request-restart' }),
  };
}

export function isPlayable(legalMoves: LegalMove[], cardId: string): boolean {
  return legalMoves.some(
    (move) =>
      move.move === 'play_card' &&
      typeof move.args === 'object' &&
      move.args !== null &&
      'cardId' in move.args &&
      move.args.cardId === cardId,
  );
}
