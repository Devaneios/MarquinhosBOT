import { useRoomConnectionContext } from '@/platform/realtime/colyseus/RoomConnectionContext';
import { useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PresenceGame } from './presenceContext';
import { discordSdk, isMock } from './sdk';

async function publish(
  activity: {
    assets?: { large_image: string; large_text: string };
    party?: { size: number[] };
    details: string;
    state: string;
    timestamps: { start: number };
  } | null,
) {
  try {
    await discordSdk.commands.setActivity({ activity });
  } catch {
    // Presence is optional. A rejected RPC must never interrupt a match.
  }
}

/** Coalesces updates for one mounted game and clears its Discord status on exit. */
export function useRichPresence(details: string, state: string) {
  const table = useContext(PresenceGame);
  const game = table?.game;
  const room = useRoomConnectionContext()?.roomState;
  const { t } = useTranslation('games');
  const label = game ? t(`${game}.name`) : '';
  const occupied =
    room?.members.filter((m) => m.role === 'player').length ??
    table?.occupied ??
    0;
  const capacity = room?.maxPlayers ?? table?.capacity ?? 0;
  const [start] = useState(() => Math.floor(Date.now() / 1000));
  const last = useRef<{ time: number; signature: string } | null>(null);
  useEffect(() => {
    if (isMock) return;
    const origin = import.meta.env.VITE_API_ORIGIN?.replace(/\/$/, '');
    const activity = {
      details,
      state,
      timestamps: { start },
      ...(game
        ? {
            assets: {
              large_image: origin?.startsWith('https://')
                ? `${origin}/presence/${game}.png`
                : `game-${game}`,
              large_text: label,
            },
          }
        : {}),
      ...(game && capacity > 1 && occupied > 0 && occupied <= capacity
        ? { party: { size: [occupied, capacity] } }
        : {}),
    };
    const signature = JSON.stringify(activity);
    if (last.current?.signature === signature) return;
    const delay = Math.max(400, (last.current?.time ?? 0) + 4000 - Date.now());
    const timer = setTimeout(() => {
      last.current = { time: Date.now(), signature };
      void publish(activity);
    }, delay);
    return () => clearTimeout(timer);
  }, [details, state, start, game, label, occupied, capacity]);
  useEffect(
    () => () => {
      if (last.current) void publish(null);
      last.current = null;
    },
    [],
  );
}
