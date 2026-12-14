import {
  useGameStatus,
  type Status,
} from '@/games/shared/presence/useGameStatus';
import { useRoomConnectionContext } from '@/platform/realtime/colyseus/RoomConnectionContext';
import type { ActivityMessage } from '@/platform/realtime/colyseus/connection';
import type { GameId } from '@marquinhos/contracts/activity/gameId';
import { serverMessageSchema as boggle } from '@marquinhos/contracts/activity/games/boggleWordRace';
import { serverMessageSchema as hangman } from '@marquinhos/contracts/activity/games/hangman';
import { serverMessageSchema as mines } from '@marquinhos/contracts/activity/games/minesweeperVersus';
import { serverMessageSchema as trivia } from '@marquinhos/contracts/activity/games/triviaQuiz';
import { serverMessageSchema as search } from '@marquinhos/contracts/activity/games/wordSearchRace';
import { serverMessageSchema as race } from '@marquinhos/contracts/activity/games/wordleRace';
import { parseMessage } from '@marquinhos/contracts/activity/protocol';
import { useEffect, useState } from 'react';

// Only mounted in rooms without a board. The room provider replays initial
// messages to late subscribers and remounts this view after a game change.
function progressFor(game: GameId, user: string) {
  let found = 0;
  let total = 0;
  let revealed = 0;
  let maxAttempts = 0;
  let attempts = 0;
  return (raw: ActivityMessage): Status | undefined => {
    switch (game) {
      case 'trivia-quiz': {
        const msg = parseMessage(trivia, raw);
        if (msg?.type === 'game_end') return 'quizEnd';
        if (msg?.type === 'state_update') {
          if (msg.payload.finished) return 'quizEnd';
          return msg.payload.currentQuestionIndex < 0
            ? 'waiting'
            : ['quiz', msg.payload.currentQuestionIndex + 1];
        }
        break;
      }
      case 'boggle-word-race': {
        const msg = parseMessage(boggle, raw);
        if (msg?.type === 'game_over') return 'over';
        if (msg?.type === 'word_accepted') return 'found';
        if (msg?.type === 'init')
          return msg.payload.state.ended
            ? 'over'
            : ['boggle', msg.payload.state.players.length];
        break;
      }
      case 'word-search-race': {
        const msg = parseMessage(search, raw);
        if (msg?.type === 'game_over') return msg.payload.reason;
        if (msg?.type === 'init') {
          found = msg.payload.found.length;
          total = msg.payload.words.length;
          return msg.payload.ended ? 'over' : ['search', found, total];
        }
        if (msg?.type === 'word_found' && found < total)
          return ['search', ++found, total];
        break;
      }
      case 'hangman': {
        const msg = parseMessage(hangman, raw);
        if (msg?.type !== 'init' && msg?.type !== 'game_state') break;
        const { gameOver, won, strikes, maxStrikes } = msg.payload;
        if (gameOver) return won ? 'saved' : 'loss';
        return strikes + 1 === maxStrikes
          ? 'lastChance'
          : ['hang', strikes, maxStrikes];
      }
      case 'minesweeper-versus': {
        const msg = parseMessage(mines, raw);
        if (msg?.type === 'game_over') return ['minesDone', revealed];
        if (msg?.type === 'init')
          revealed = msg.payload.grid
            .flat()
            .filter((cell) => cell.revealed).length;
        else if (msg?.type === 'reveal')
          revealed += msg.payload.revealedTiles.length;
        else break;
        return [msg.payload.gameOver ? 'minesDone' : 'mines', revealed];
      }
      case 'wordle-race': {
        const msg = parseMessage(race, raw);
        if (!msg) break;
        if (msg.type === 'game_ended') return 'over';
        if (msg.type === 'init') {
          const state = msg.payload;
          maxAttempts = state.maxAttempts;
          attempts = state.currentPlayerGuesses.length;
          if (state.firstSolver === user) return 'first';
          if (state.currentPlayerSolved) return ['solved', attempts];
          if (state.gameOver) return 'over';
          if (state.currentPlayerExhausted) return 'exhausted';
        } else if (
          msg.type === 'player_solved' &&
          msg.payload.userId === user
        ) {
          return msg.payload.firstSolver ? 'first' : ['solved', attempts];
        } else if (
          msg.type === 'player_exhausted' &&
          msg.payload.userId === user
        )
          return 'exhausted';
        else if (
          msg.type === 'guess_submitted' &&
          msg.payload.userId === user
        ) {
          attempts = msg.payload.attempts;
          if (msg.payload.solved) return ['solved', attempts];
        } else break;
        if (!maxAttempts) break;
        return attempts >= maxAttempts
          ? 'exhausted'
          : ['race', attempts + 1, maxAttempts];
      }
    }
  };
}

/** Follows validated room events without opening another game connection. */
export default function RoomProgress() {
  const ctx = useRoomConnectionContext();
  const game = ctx?.roomState?.game;
  const [read] = useState(() =>
    game && ctx ? progressFor(game, ctx.currentUserId) : null,
  );
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    if (!ctx || !read) return;
    return ctx.subscribe((raw) => {
      const next = read(raw);
      if (next) setStatus(next);
    });
  }, [ctx, read]);
  useGameStatus(status);
  return null;
}
