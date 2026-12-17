import { useGameStatus } from '@/games/shared/presence/useGameStatus';
import { menuButtonPrimary } from '@/games/shared/shell/menu/menuButtons';
import { useRoomConnectionContext } from '@/platform/realtime/colyseus/RoomConnectionContext';
import {
  serverMessageSchema,
  type TicTacToeClientMessage,
} from '@marquinhos/contracts/activity/games/ticTacToe';
import { parseMessage } from '@marquinhos/contracts/activity/protocol';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TicTacToeCanvas } from '../rendering/TicTacToeCanvas';
import { boardStatus } from '../session/presence';
import {
  applyTicTacToeMessage,
  initialTicTacToeView,
} from '../session/ticTacToeMessages';

// Renders the Tic-Tac-Toe board inside a multiplayer Room view — driven by
// RoomConnectionContext (the room's one shared connection) instead of
// TicTacToeGame's own useColyseusRoom call, sharing applyTicTacToeMessage
// with the standalone path.
export function TicTacToeRoomBoard() {
  const ctx = useRoomConnectionContext();
  const { t } = useTranslation(['tic-tac-toe', 'common']);
  const [view, setView] = useState(initialTicTacToeView);
  const { state: gameState, player, error } = view;

  useEffect(() => {
    if (!ctx) return;
    return ctx.subscribe((raw) => {
      const message = parseMessage(serverMessageSchema, raw);
      if (message)
        setView((current) => applyTicTacToeMessage(current, message));
    });
  }, [ctx]);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(
      () => setView((current) => ({ ...current, error: '' })),
      3000,
    );
    return () => clearTimeout(timer);
  }, [error]);

  const isGameOver = gameState.winner !== null || gameState.isDraw;
  const isMyTurn = gameState.currentPlayer === player;
  const statusText = isGameOver
    ? gameState.winner
      ? gameState.winner === player
        ? t('tic-tac-toe:youWinBang')
        : t('tic-tac-toe:playerWins', { player: gameState.winner })
      : t('tic-tac-toe:draw')
    : t(isMyTurn ? 'tic-tac-toe:turnYour' : 'tic-tac-toe:turnOpponent', {
        player: gameState.currentPlayer,
      });

  useGameStatus(boardStatus(view));
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-4">
      <div className="text-sm font-semibold text-marquinhos-text">
        {statusText}
      </div>
      {error && (
        <div className="notch-4 border border-marquinhos-danger bg-marquinhos-danger/10 px-4 py-2 text-sm text-marquinhos-danger">
          {error}
        </div>
      )}
      <TicTacToeCanvas
        state={gameState}
        player={player}
        role={ctx?.role ?? null}
        gameOver={isGameOver}
        onMove={(row, col) =>
          ctx?.send({
            type: 'move',
            payload: { row, col },
          } satisfies TicTacToeClientMessage)
        }
      />
      {isGameOver && ctx?.role === 'player' && (
        <button
          type="button"
          className={menuButtonPrimary}
          onClick={() =>
            ctx.send({ type: 'restart' } satisfies TicTacToeClientMessage)
          }
        >
          {t('common:playAgain')}
        </button>
      )}
    </div>
  );
}
