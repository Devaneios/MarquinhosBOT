import type { WordleTheme } from '@marquinhos/contracts/wordle';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getWordleTheme, saveWordleTheme } from '../api/wordleThemeApi';

export function useWordleGuildTheme(token: string, guildId: string) {
  const [theme, setTheme] = useState<WordleTheme>('default');
  const revision = useRef(0);
  useEffect(() => {
    let active = true;
    setTheme('default');
    const refresh = () => {
      const request = ++revision.current;
      void getWordleTheme(token, guildId)
        .then((value) => {
          if (active && request === revision.current) setTheme(value);
        })
        .catch(() => {
          // Keep the last known appearance if the preference service is unavailable.
        });
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [token, guildId]);
  const save = useCallback(
    async (value: WordleTheme) => {
      const saved = await saveWordleTheme(token, guildId, value);
      ++revision.current;
      setTheme(saved);
    },
    [token, guildId],
  );
  return { theme, save };
}
