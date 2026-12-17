import { useGameStatus } from '@/games/shared/presence/useGameStatus';
import { menuButtonPrimary } from '@/games/shared/shell/menu/menuButtons';
import { useRoomConnectionContext } from '@/platform/realtime/colyseus/RoomConnectionContext';
import {
  serverMessageSchema,
  type TowerClientMessage,
} from '@marquinhos/contracts/activity/games/towerUnstable';
import { parseMessage } from '@marquinhos/contracts/activity/protocol';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TowerCanvas } from '../rendering/TowerCanvas';
import { boardStatus } from '../session/presence';
import { applyTowerMessage, initialTowerView } from '../session/towerMessages';

// Renders Tower Unstable inside a multiplayer Room view — driven by
// RoomConnectionContext instead of TowerBoard's own useColyseusRoom call,
// reusing the extracted TowerCanvas presentational component.
export function TowerRoomBoard() {
  const ctx = useRoomConnectionContext();
  const { t } = useTranslation(['tower-unstable', 'common']);
  const [view, setView] = useState(initialTowerView);
  const { state, error, restartStatus, restartRequested } = view;

  useEffect(() => {
    if (!ctx) return;
    return ctx.subscribe((raw) => {
      const message = parseMessage(serverMessageSchema, raw);
      if (message) setView((current) => applyTowerMessage(current, message));
    });
  }, [ctx]);

  const userId = ctx?.currentUserId ?? '';
  const winnerIsMe = state?.status === 'ended' && state.winner === userId;

  useGameStatus(boardStatus(view, userId));
  return (
    <div className="flex flex-1 flex-col items-center gap-4 p-4">
      <div className="relative border border-marquinhos-border bg-marquinhos-bg">
        <TowerCanvas
          state={state}
          userId={userId}
          role={ctx?.role ?? null}
          onPull={(level, position) =>
            ctx?.send({
              type: 'pull',
              payload: { level, position },
            } satisfies TowerClientMessage)
          }
        />
        {!state && (
          <div className="font-pixel animate-pong-blink absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-sm text-marquinhos-text">
            {t('tower-unstable:waitingOpponent')}
          </div>
        )}
      </div>

      {state?.lastPull && (
        <div className="text-xs text-marquinhos-text-dim">
          {t('tower-unstable:lastPullInstability', {
            percent: (state.lastPull.instability * 100).toFixed(1),
          })}
        </div>
      )}

      {error && <div className="text-sm text-marquinhos-danger">{error}</div>}

      {state?.status === 'ended' && (
        <div className="flex flex-col items-center gap-3">
          <div className="font-pixel text-xl text-marquinhos-text">
            {winnerIsMe
              ? t('tower-unstable:youWin')
              : t('tower-unstable:towerToppled')}
          </div>
          {ctx?.role === 'player' && (
            <button
              type="button"
              className={menuButtonPrimary}
              disabled={restartRequested}
              onClick={() => {
                ctx.send({ type: 'restart' } satisfies TowerClientMessage);
                setView((current) => ({ ...current, restartRequested: true }));
              }}
            >
              {restartRequested
                ? t('tower-unstable:waitingRematch', {
                    votes: restartStatus?.votes ?? 1,
                    required: restartStatus?.required ?? 2,
                  })
                : t('tower-unstable:rematch')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
