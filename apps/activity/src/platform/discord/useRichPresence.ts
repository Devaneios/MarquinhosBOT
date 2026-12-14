import { useEffect, useRef, useState } from 'react';
import { discordSdk, isMock } from './sdk';

async function publish(
  activity: {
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
  const [start] = useState(() => Math.floor(Date.now() / 1000));
  const last = useRef<{ time: number; state: string; details: string } | null>(
    null,
  );
  useEffect(() => {
    if (
      isMock ||
      (last.current?.state === state && last.current.details === details)
    )
      return;
    const delay = Math.max(400, (last.current?.time ?? 0) + 4000 - Date.now());
    const timer = setTimeout(() => {
      last.current = { time: Date.now(), state, details };
      void publish({ details, state, timestamps: { start } });
    }, delay);
    return () => clearTimeout(timer);
  }, [details, state, start]);
  useEffect(
    () => () => {
      if (last.current) void publish(null);
      last.current = null;
    },
    [],
  );
}
