import { useGameStatus } from '@/games/shared/presence/useGameStatus';
import { useRoomConnectionContext } from '@/platform/realtime/colyseus/RoomConnectionContext';
import {
  serverMessageSchema,
  type RpsClientMessage,
  type RpsPick,
} from '@marquinhos/contracts/activity/games/rockPaperScissors';
import { parseMessage } from '@marquinhos/contracts/activity/protocol';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PICK_ICONS } from '../constants';
import { boardStatus } from '../session/presence';
import {
  advanceAfterRoundResult,
  applyRpsMessage,
  initialRpsView,
  ROUND_RESULT_DISPLAY_MS,
} from '../session/rpsMessages';
import { PickButton } from './RpsBoard';

// Renders Rock-Paper-Scissors inside a multiplayer Room view — driven by
// RoomConnectionContext instead of RpsBoard's own useColyseusRoom call.
// Unlike RpsBoard, gates picking on `role` explicitly: the server already
// assigns a spectator playerId: null, but RpsBoard's own disabled condition
// (`roundState.submitted.includes(playerId)`) never matches null, so a
// spectator could optimistically "pick" client-side before the server's
// rejection came back — a real UX gap this room path fixes rather than
// carries over.
export function RpsRoomBoard() {
  const ctx = useRoomConnectionContext();
  const { t } = useTranslation(['rock-paper-scissors', 'common']);
  const [view, setView] = useState(initialRpsView);
  const {
    playerId,
    phase,
    roundState,
    finalScore,
    myPick,
    roundResult,
    error,
  } = view;

  useEffect(() => {
    if (!ctx) return;
    return ctx.subscribe((raw) => {
      const message = parseMessage(serverMessageSchema, raw);
      if (message) setView((current) => applyRpsMessage(current, message));
    });
  }, [ctx]);

  useEffect(() => {
    if (phase !== 'round_result') return;
    const timer = setTimeout(
      () => setView(advanceAfterRoundResult),
      ROUND_RESULT_DISPLAY_MS,
    );
    return () => clearTimeout(timer);
  }, [phase]);

  const role = ctx?.role ?? null;
  const canPick = role !== 'spectator' && role !== 'queued';

  const handlePick = (pick: RpsPick) => {
    if (!canPick || myPick || !roundState) return;
    setView((current) => ({ ...current, myPick: pick }));
    ctx?.send({ type: 'pick', payload: { pick } } satisfies RpsClientMessage);
  };

  useGameStatus(boardStatus(view));
  if (!roundState) {
    return (
      <div className="flex flex-1 items-center justify-center p-4 text-sm text-marquinhos-text-dim">
        {t('common:connecting')}
      </div>
    );
  }

  const scores = finalScore ?? roundState.scores;
  const isPlayerWinning =
    playerId === 'player1'
      ? scores.player1 > scores.player2
      : playerId === 'player2'
        ? scores.player2 > scores.player1
        : false;

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 p-4 sm:p-6">
      <div className="flex w-full max-w-md items-center justify-between gap-4">
        <div className="flex-1 text-center">
          <div className="text-xs uppercase tracking-[0.24em] text-marquinhos-text-dim">
            {t('score')}
          </div>
          <div className="font-pixel text-2xl sm:text-3xl">
            {playerId === 'player2'
              ? `${scores.player2} - ${scores.player1}`
              : `${scores.player1} - ${scores.player2}`}
          </div>
        </div>
        <div className="flex-1 text-center">
          <div className="text-xs uppercase tracking-[0.24em] text-marquinhos-text-dim">
            {t('round')}
          </div>
          <div className="font-pixel text-2xl sm:text-3xl">
            {roundState.round} / {Math.ceil(roundState.bestOf / 2) + 1}
          </div>
        </div>
      </div>

      {phase === 'playing' && (
        <div className="flex flex-col gap-4">
          <div className="text-center text-sm uppercase tracking-[0.2em] text-marquinhos-text-dim">
            {t('chooseMove')}
          </div>
          <div className="flex justify-center gap-3">
            {(['rock', 'paper', 'scissors'] as const).map((pick) => (
              <PickButton
                key={pick}
                pick={pick}
                onClick={() => handlePick(pick)}
                disabled={!canPick || myPick !== null}
                isMyPick={myPick === pick}
                isOtherPick={false}
                isWinner={false}
              />
            ))}
          </div>
        </div>
      )}

      {phase === 'round_result' && roundResult && (
        <div className="flex w-full max-w-md justify-around gap-4">
          <div className="flex flex-col items-center gap-2">
            <div className="text-4xl sm:text-5xl">
              {
                PICK_ICONS[
                  playerId === 'player2'
                    ? roundResult.p2Pick
                    : roundResult.p1Pick
                ]
              }
            </div>
            <div className="text-xs uppercase tracking-[0.2em] text-marquinhos-text-dim">
              {playerId ? t('common:you') : 'P1'}
            </div>
          </div>
          <div className="flex flex-col items-center justify-center">
            {roundResult.winner === null && (
              <div className="font-pixel text-lg text-marquinhos-accent">
                {t('draw')}
              </div>
            )}
            {playerId && roundResult.winner === playerId && (
              <div className="font-pixel text-lg text-marquinhos-accent">
                {t('roundWin')}
              </div>
            )}
            {playerId &&
              roundResult.winner &&
              roundResult.winner !== playerId && (
                <div className="font-pixel text-lg text-marquinhos-danger">
                  {t('roundLose')}
                </div>
              )}
            {!playerId && roundResult.winner && (
              <div className="font-pixel text-lg text-marquinhos-accent">
                {roundResult.winner === 'player1' ? 'P1' : 'P2'}
              </div>
            )}
          </div>
          <div className="flex flex-col items-center gap-2">
            <div className="text-4xl sm:text-5xl">
              {
                PICK_ICONS[
                  playerId === 'player2'
                    ? roundResult.p1Pick
                    : roundResult.p2Pick
                ]
              }
            </div>
            <div className="text-xs uppercase tracking-[0.2em] text-marquinhos-text-dim">
              {playerId ? t('opponent') : 'P2'}
            </div>
          </div>
        </div>
      )}

      {phase === 'match_end' && (
        <div className="notch-8 flex flex-col items-center gap-2 border border-marquinhos-border bg-marquinhos-panel px-8 py-6 text-center">
          <div
            className={`font-pixel text-2xl ${
              playerId && !isPlayerWinning
                ? 'text-marquinhos-danger'
                : 'text-marquinhos-accent'
            }`}
          >
            {playerId
              ? t(isPlayerWinning ? 'outcomeWin' : 'outcomeLose')
              : scores.player1 >= scores.player2
                ? 'P1'
                : 'P2'}
          </div>
          <div className="text-sm text-marquinhos-text-dim">
            {playerId === 'player2'
              ? `${scores.player2} - ${scores.player1}`
              : `${scores.player1} - ${scores.player2}`}
          </div>
        </div>
      )}

      {error && (
        <div className="notch-6 border border-marquinhos-danger/40 bg-marquinhos-danger/10 p-3 text-center text-sm text-marquinhos-danger">
          {error}
        </div>
      )}
    </div>
  );
}
