import type common from '@/i18n/locales/pt-BR/common.json';
import type { ColyseusConnectionState } from '@/platform/realtime/colyseus/connection';
import { createContext, useContext, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

type Key = keyof typeof common.presence;
export type Status = Key | [Key, number, number?];
export type BoardReport = {
  text: string;
  occupied?: number;
  capacity?: number;
  spectator?: boolean;
  offline: boolean;
};
export const Report = createContext<
  ((state: BoardReport | null) => void) | null
>(null);

/** Reports a localized, public summary. Only numeric substitutions are accepted. */
export function useGameStatus(
  status: Status | null,
  connection?: ColyseusConnectionState,
  table?: { occupied: number; capacity: number; spectator: boolean },
) {
  const report = useContext(Report);
  const { t } = useTranslation('common');
  const [key, n, m] = Array.isArray(status) ? status : [status];
  const visible = !key
    ? null
    : !connection || connection === 'connected'
      ? key
      : connection === 'connecting'
        ? 'connecting'
        : 'offline';
  const text = visible ? t(`presence.${visible}`, { n, m }) : null;
  const { occupied, capacity, spectator } = table ?? {};
  const offline = visible === 'offline' || visible === 'connecting';
  useEffect(() => {
    if (!report || !text) return;
    report({ text, occupied, capacity, spectator, offline });
    return () => report(null);
  }, [report, text, occupied, capacity, spectator, offline]);
}
