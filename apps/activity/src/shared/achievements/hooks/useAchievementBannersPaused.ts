import { useContext, useLayoutEffect } from 'react';
import { AcquirePauseContext } from '../contexts';

/** Freezes the queue and remaining display times while this owner is paused. */
export function useAchievementBannersPaused(paused: boolean) {
  const acquirePause = useContext(AcquirePauseContext);
  useLayoutEffect(() => {
    if (!paused) return;
    return acquirePause();
  }, [acquirePause, paused]);
}
