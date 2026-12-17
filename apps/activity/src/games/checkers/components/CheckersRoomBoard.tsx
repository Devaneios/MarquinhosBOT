import { useGameStatus } from '@/games/shared/presence/useGameStatus';
import { menuButtonPrimary } from '@/games/shared/shell/menu/menuButtons';
import { useRoomConnectionContext } from '@/platform/realtime/colyseus/RoomConnectionContext';
import {
  serverMessageSchema,
  type CheckersClientMessage,
  type Color,
} from '@marquinhos/contracts/activity/games/checkers';
import { parseMessage } from '@marquinhos/contracts/activity/protocol';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckersCanvas } from '../rendering/CheckersCanvas';
import {
  applyCheckersMessage,
  initialCheckersView,
} from '../session/checkersMessages';
import { boardStatus } from '../session/presence';

function colorKey(color: Color): 'colorBlack' | 'colorRed' {
  return color === 'black' ? 'colorBlack' : 'colorRed';
}

// Renders the Checkers board inside a multiplayer Room view — driven by
// RoomConnectionContext instead of CheckersBoard's own useColyseusRoom call.
export function CheckersRoomBoard() {
  const ctx = useRoomConnectionContext();
  const { t } = useTranslation(['checkers', 'common']);
  const [view, setView] = useState(initialCheckersView);

  useEffect(() => {
    if (!ctx) return;
    return ctx.subscribe((raw) => {
      const message = parseMessage(serverMessageSchema, raw);
      if (message) setView((current) => applyCheckersMessage(current, message));
    });
  }, [ctx]);

  const { state, myColor, notice } = view;
  const isMyTurn = !!state && !state.winner && state.turn === myColor;

  useGameStatus(boardStatus(view));
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-4">
      <CheckersCanvas
        state={state}
        myColor={myColor}
        role={ctx?.role ?? null}
        onMove={(from, to) =>
          ctx?.send({
            type: 'move',
            payload: { from, to },
          } satisfies CheckersClientMessage)
        }
        clearSelectionSignal={view.clearSelectionSignal}
      />

      <div className="font-pixel text-sm tracking-[0.2em] text-marquinhos-text-dim">
        {state?.winner
          ? t('checkers:wins', {
              color: t(`checkers:${colorKey(state.winner)}`),
            })
          : isMyTurn
            ? t('checkers:yourTurn')
            : state
              ? t('checkers:turnToMove', {
                  color: t(`checkers:${colorKey(state.turn)}`),
                })
              : ''}
      </div>

      {notice && (
        <div className="text-sm text-marquinhos-text-dim">
          {t(`checkers:${notice}`)}
        </div>
      )}

      {state?.winner && ctx?.role === 'player' && (
        <button
          type="button"
          className={menuButtonPrimary}
          onClick={() =>
            ctx.send({ type: 'restart' } satisfies CheckersClientMessage)
          }
        >
          {t('common:playAgain')}
        </button>
      )}
    </div>
  );
}
