import { useGameStatus } from '@/games/shared/presence/useGameStatus';
import { menuButtonPrimary } from '@/games/shared/shell/menu/menuButtons';
import { useRoomConnectionContext } from '@/platform/realtime/colyseus/RoomConnectionContext';
import {
  serverMessageSchema,
  type ConnectFourClientMessage,
} from '@marquinhos/contracts/activity/games/connectFour';
import { parseMessage } from '@marquinhos/contracts/activity/protocol';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConnectFourCanvas } from '../rendering/ConnectFourCanvas';
import {
  applyConnectFourMessage,
  initialConnectFourView,
} from '../session/connectFourMessages';
import { boardStatus } from '../session/presence';

// Renders the Connect Four board inside a multiplayer Room view — driven by
// RoomConnectionContext instead of ConnectFourBoard's own useColyseusRoom
// call, mirroring the same init/state/opponent_*/restart_status message
// handling ConnectFourBoard.tsx already does for the standalone path.
//
// Gating is on `ctx.role`, not just the server-assigned `disc` (which is
// null for non-players anyway): `mySide` starts as `null` here, so a fresh
// mount is already safe, but role is the one signal RoomConnectionProvider
// keeps live across a mid-room seat change (rotate_seat) that doesn't
// remount this component the way a switch_game does — trust it over the
// message-derived local state for the interactive gate.
export function ConnectFourRoomBoard() {
  const ctx = useRoomConnectionContext();
  const { t } = useTranslation(['connect-four', 'common']);
  const [view, setView] = useState(initialConnectFourView);
  const { mySide, state, restartStatus } = view;

  useEffect(() => {
    if (!ctx) return;
    return ctx.subscribe((raw) => {
      const message = parseMessage(serverMessageSchema, raw);
      if (message)
        setView((current) => applyConnectFourMessage(current, message));
    });
  }, [ctx]);

  const isMyTurn =
    !!state && !state.winner && !state.isDraw && mySide === state.currentTurn;
  const role = ctx?.role ?? null;
  const interactive = isMyTurn && role !== 'spectator' && role !== 'queued';
  const isMatchOver = Boolean(state?.winner || state?.isDraw);
  const winnerLabel =
    state?.winner === 'p1'
      ? t('connect-four:player1')
      : t('connect-four:player2');

  useGameStatus(boardStatus(view));
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-4">
      {state && (
        <div className="font-pixel text-sm text-marquinhos-accent">
          {state.winner
            ? t('connect-four:playerWins', { player: winnerLabel })
            : state.isDraw
              ? t('connect-four:draw')
              : isMyTurn
                ? t('connect-four:yourTurn')
                : t('connect-four:opponentTurn')}
        </div>
      )}
      <ConnectFourCanvas
        state={state}
        interactive={interactive}
        onDrop={(col) =>
          ctx?.send({
            type: 'drop',
            payload: { col },
          } satisfies ConnectFourClientMessage)
        }
      />
      {isMatchOver && role === 'player' && (
        <button
          type="button"
          className={menuButtonPrimary}
          onClick={() =>
            ctx?.send({ type: 'restart' } satisfies ConnectFourClientMessage)
          }
        >
          {restartStatus
            ? t('connect-four:rematchWithVotes', {
                votes: restartStatus.votes,
                required: restartStatus.required,
              })
            : t('connect-four:rematch')}
        </button>
      )}
    </div>
  );
}
