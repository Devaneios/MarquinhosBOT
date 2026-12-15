import { PresenceGame, PublishGame } from '@/platform/discord/presenceContext';
import { useRichPresence } from '@/platform/discord/useRichPresence';
import { useRoomConnectionContext } from '@/platform/realtime/colyseus/RoomConnectionContext';
import type { GameId } from '@marquinhos/contracts/activity/gameId';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Report, type BoardReport } from './useGameStatus';

type Props = { game: GameId; room?: boolean; children: ReactNode };

/** Owns one presence clock per game route, including changes of game within a room. */
export function GamePresence(props: Props) {
  const [board, report] = useState<BoardReport | null>(null);
  const publish = useContext(PublishGame);
  const ctx = useRoomConnectionContext();
  const role = props.room
    ? ctx?.connectionState === 'connected'
      ? ctx.role
      : null
    : board?.offline
      ? null
      : board?.spectator
        ? 'spectator'
        : board?.capacity
          ? 'player'
          : 'solo';
  const game = props.game;
  useEffect(() => {
    if (!publish || !role) return;
    publish({ game, role });
    return () => publish(null);
  }, [game, role, publish]);
  return (
    <PresenceGame.Provider
      value={{ game, occupied: board?.occupied, capacity: board?.capacity }}
    >
      <Report.Provider value={report}>
        {game === 'wordle' && !props.room ? (
          props.children
        ) : (
          <Provider key={game} {...props} board={board} />
        )}
      </Report.Provider>
    </PresenceGame.Provider>
  );
}

function Provider({
  game,
  children,
  room,
  board,
}: Props & { board: BoardReport | null }) {
  const { t } = useTranslation(['common', 'games']);
  const ctx = useRoomConnectionContext();
  const summary = board?.text;
  const players =
    ctx?.roomState?.members.filter((member) => member.role === 'player')
      .length ?? 0;
  const watching = ctx?.role === 'spectator' || board?.spectator;
  const title = t(
    ctx?.role === 'queued'
      ? 'presence.queued'
      : watching
        ? 'presence.watching'
        : 'presence.playing',
    {
      game: t(`games:${game}.name`),
    },
  );
  function status() {
    if (!room || !ctx) return summary ?? t('presence.menu');
    if (ctx.connectionState !== 'connected')
      return t(
        ctx.connectionState === 'connecting'
          ? 'presence.connecting'
          : 'presence.offline',
      );
    if (ctx.role === 'queued') return t('presence.queue');
    if (watching) return t('presence.spectating', { n: players });
    return (
      summary ??
      t(
        ctx.roomState?.matchInProgress
          ? 'presence.room'
          : 'presence.waitingRoom',
        { n: players },
      )
    );
  }
  useRichPresence(title, status());
  return children;
}
