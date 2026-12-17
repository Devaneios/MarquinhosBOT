import { useGameStatus } from '@/games/shared/presence/useGameStatus';
import { menuButtonPrimary } from '@/games/shared/shell/menu/menuButtons';
import { useRoomConnectionContext } from '@/platform/realtime/colyseus/RoomConnectionContext';
import {
  serverMessageSchema,
  type ChainEnd,
  type DominoesClientMessage,
  type Tile,
} from '@marquinhos/contracts/activity/games/dominoesBlock';
import { parseMessage } from '@marquinhos/contracts/activity/protocol';
import { legalEndsFor } from '@marquinhos/domain/games/dominoes-block/legality';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DominoesBlockCanvas } from '../rendering/DominoesBlockCanvas';
import {
  applyDominoesMessage,
  initialDominoesView,
  isMatchOver,
} from '../session/dominoesMessages';
import { boardStatus } from '../session/presence';

// Renders Dominoes inside a multiplayer Room view — driven by
// RoomConnectionContext instead of DominoesBlockBoard's own useColyseusRoom
// call, reusing the same DominoesBlockCanvas presentational component.
export function DominoesBlockRoomBoard() {
  const ctx = useRoomConnectionContext();
  const { t } = useTranslation(['dominoes-block', 'common']);
  const [view, setView] = useState(initialDominoesView);
  const { state, rejection, restartStatus, restartRequested } = view;
  const [selectedTile, setSelectedTile] = useState<Tile | null>(null);
  const [pendingEnds, setPendingEnds] = useState<ChainEnd[] | null>(null);

  useEffect(() => {
    if (!ctx) return;
    return ctx.subscribe((raw) => {
      const message = parseMessage(serverMessageSchema, raw);
      if (message) setView((current) => applyDominoesMessage(current, message));
    });
  }, [ctx]);

  const selfId = ctx?.currentUserId ?? '';
  const matchOver = isMatchOver(state);
  const isMyTurn = Boolean(
    state &&
    !matchOver &&
    state.currentPlayer === selfId &&
    ctx?.role !== 'spectator' &&
    ctx?.role !== 'queued',
  );

  function sendPlay(tile: Tile, end?: ChainEnd) {
    ctx?.send({
      type: 'play',
      payload: end ? { tile, end } : { tile },
    } satisfies DominoesClientMessage);
    setSelectedTile(null);
    setPendingEnds(null);
  }

  function handleTileClick(tile: Tile) {
    if (!state || state.currentPlayer !== selfId) return;
    if (state.chain.length === 0) {
      sendPlay(tile);
      return;
    }
    const ends = legalEndsFor(tile, state.leftEnd, state.rightEnd);
    if (ends.length === 0) return;
    if (ends.length === 1) {
      sendPlay(tile, ends[0]);
      return;
    }
    setSelectedTile(tile);
    setPendingEnds(ends);
  }

  useGameStatus(boardStatus(view, selfId));
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-4">
      <div className="relative max-w-full notch-8 border border-marquinhos-border bg-[#1c1b1c] shadow-[0_20px_40px_rgba(0,0,0,0.35)]">
        <DominoesBlockCanvas
          state={state}
          selfId={selfId}
          selectedTile={selectedTile}
          role={ctx?.role ?? null}
          onTileClick={handleTileClick}
        />

        {state && pendingEnds && pendingEnds.length === 2 && (
          <div className="absolute bottom-24 left-1/2 flex -translate-x-1/2 gap-3">
            {pendingEnds.map((end) => (
              <button
                key={end}
                type="button"
                className="notch-6 border border-marquinhos-accent bg-marquinhos-accent px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-black"
                onClick={() => selectedTile && sendPlay(selectedTile, end)}
              >
                {t('playEnd', {
                  end: t(end === 'left' ? 'endLeft' : 'endRight'),
                })}
              </button>
            ))}
            <button
              type="button"
              className="notch-6 border border-marquinhos-border bg-marquinhos-panel px-4 py-2 text-xs uppercase tracking-[0.2em] text-marquinhos-text-dim"
              onClick={() => {
                setSelectedTile(null);
                setPendingEnds(null);
              }}
            >
              {t('cancel')}
            </button>
          </div>
        )}
      </div>

      {state && !matchOver && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={!isMyTurn}
            className="notch-6 border border-marquinhos-border bg-marquinhos-panel px-5 py-2.5 text-xs uppercase tracking-[0.2em] text-marquinhos-text transition hover:border-marquinhos-border-hover disabled:cursor-not-allowed disabled:opacity-40"
            onClick={() =>
              ctx?.send({ type: 'pass' } satisfies DominoesClientMessage)
            }
          >
            {t('pass')}
          </button>
        </div>
      )}

      {matchOver && state && (
        <div className="flex flex-col items-center gap-3">
          <div className="font-pixel text-lg text-marquinhos-text">
            {state.blocked
              ? t('outcomeBlocked')
              : state.winners?.includes(selfId)
                ? t('outcomeWin')
                : t('outcomeGameOver')}
          </div>
          {ctx?.role === 'player' && (
            <button
              type="button"
              className={menuButtonPrimary}
              disabled={restartRequested}
              onClick={() => {
                ctx.send({ type: 'restart' } satisfies DominoesClientMessage);
                setView((current) => ({ ...current, restartRequested: true }));
              }}
            >
              {restartRequested
                ? t('waitingRematch', {
                    votes: restartStatus?.votes ?? 1,
                    required: restartStatus?.required ?? state.players.length,
                  })
                : t('common:playAgain')}
            </button>
          )}
        </div>
      )}

      {rejection && (
        <div className="text-sm text-marquinhos-danger">{rejection}</div>
      )}
    </div>
  );
}
