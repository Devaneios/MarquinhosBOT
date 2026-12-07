import { useEffect, useState } from 'react';
import {
  DESKTOP_MEDIA_QUERY,
  DESKTOP_SLOT_LIMIT,
  MOBILE_SLOT_LIMIT,
} from '../constants';

function getSlotLimit(media: MediaQueryList): number {
  return media.matches ? DESKTOP_SLOT_LIMIT : MOBILE_SLOT_LIMIT;
}

/** Reads the shared breakpoint and subscribes to media changes until unmount. */
export function useResponsiveSlotLimit(): number {
  const [slotLimit, setSlotLimit] = useState(() =>
    getSlotLimit(window.matchMedia(DESKTOP_MEDIA_QUERY)),
  );

  useEffect(() => {
    const media = window.matchMedia(DESKTOP_MEDIA_QUERY);
    const update = () => setSlotLimit(getSlotLimit(media));
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, []);

  return slotLimit;
}
