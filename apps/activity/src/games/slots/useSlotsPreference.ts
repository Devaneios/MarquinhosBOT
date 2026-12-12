import { useState } from 'react';

export function useSlotsPreference(name: 'fast' | 'sound' | 'haptics') {
  const key = 'slots.' + name;
  const [value, setValue] = useState(() => {
    try {
      return localStorage.getItem(key) === 'true';
    } catch {
      return false;
    }
  });
  function save(next: boolean) {
    setValue(next);
    try {
      localStorage.setItem(key, String(next));
    } catch {
      // Embedded clients may block storage. Retain the choice for this mount.
    }
  }
  return [value, save] as const;
}
