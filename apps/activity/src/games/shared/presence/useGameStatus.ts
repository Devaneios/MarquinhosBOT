import type common from '@/i18n/locales/pt-BR/common.json';
import type { ColyseusConnectionState } from '@/platform/realtime/colyseus/connection';
import { createContext, useContext, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

type Key = keyof typeof common.presence;
export type Status = Key | [Key, number, number?];
export const Report = createContext<((state: string | null) => void) | null>(
  null,
);

/** Reports a localized, public summary. Only numeric substitutions are accepted. */
export function useGameStatus(
  status: Status | null,
  connection?: ColyseusConnectionState,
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
  useEffect(() => {
    if (!report || !text) return;
    report(text);
    return () => report(null);
  }, [report, text]);
}
