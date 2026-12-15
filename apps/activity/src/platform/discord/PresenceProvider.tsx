import { apiBase } from '@/platform/api/apiBase';
import { fetchContract } from '@marquinhos/api-client/browser';
import {
  syncPresence,
  type PlayingMember,
  type SharedGame,
} from '@marquinhos/contracts/http/routes/activity';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { DiscordIdentity } from './auth';
import { getParticipantDisplayNames } from './participants';
import { PlayingNowContext, PublishGame } from './presenceContext';
import { isMock } from './sdk';

/** Keeps only the active game and role visible, with per-account and per-server consent. */
export function PresenceProvider({
  identity,
  children,
}: {
  identity: DiscordIdentity;
  children: ReactNode;
}) {
  const key = `presence:${identity.guildId}:${identity.userId}`;
  const [sharing, enable] = useState(() => {
    try {
      return localStorage.getItem(key) === 'true';
    } catch {
      return false;
    }
  });
  const [game, publish] = useState<SharedGame | null>(null);
  const [members, setMembers] = useState<PlayingMember[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>(
    isMock ? 'ready' : 'loading',
  );
  const pending = useRef(Promise.resolve());
  const playing = sharing ? game : null;
  const privateGame = !!game && !sharing;
  function setSharing(enabled: boolean) {
    enable(enabled);
    try {
      localStorage.setItem(key, String(enabled));
    } catch {
      /* Session-only preference. */
    }
  }
  useEffect(() => {
    if (isMock || privateGame) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      // Serialize changes so a slow update cannot republish a game after withdrawal.
      pending.current = pending.current.then(async () => {
        if (cancelled) return;
        try {
          const { guildId, instanceId, accessToken } = identity;
          const { data } = await fetchContract(
            apiBase(),
            syncPresence,
            { body: { guildId, instanceId, accessToken, playing } },
            { signal: AbortSignal.timeout(8000) },
          );
          if (cancelled) return;
          setMembers(data);
          setStatus('ready');
          if (!playing && data.length)
            void getParticipantDisplayNames().then((value) => {
              if (!cancelled) setNames(value);
            });
        } catch {
          if (!cancelled) {
            setMembers([]);
            setStatus('unavailable');
          }
        } finally {
          if (!cancelled) timer = setTimeout(refresh, playing ? 15000 : 10000);
        }
      });
    }
    refresh();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [identity, playing, privateGame]);
  return (
    <PublishGame.Provider value={publish}>
      <PlayingNowContext.Provider
        value={{ sharing, setSharing, members, names, status }}
      >
        {children}
      </PlayingNowContext.Provider>
    </PublishGame.Provider>
  );
}
