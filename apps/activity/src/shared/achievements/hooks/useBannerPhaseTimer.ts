import { useEffect, useRef } from 'react';
import {
  BANNER_DISPLAY_MS,
  BANNER_EXIT_MS,
  BannerPhase,
  BannerPlayback,
} from '../constants';
import type { BannerClock, BannerPhaseTimerOptions } from '../types';

/** Advances display and exit phases, retaining each phase’s remaining time through pauses. */
export function useBannerPhaseTimer({
  bannerId,
  initialDelayMs,
  phase,
  timerPlayback,
  onStartLeaving,
  onFinishLeaving,
}: BannerPhaseTimerOptions) {
  const clockRef = useRef<BannerClock>({
    phase: BannerPhase.Visible,
    remainingMs: BANNER_DISPLAY_MS + initialDelayMs,
  });

  useEffect(() => {
    if (timerPlayback === BannerPlayback.Paused) return;

    if (clockRef.current.phase !== phase) {
      clockRef.current = { phase, remainingMs: BANNER_EXIT_MS };
    }

    const phaseClock = clockRef.current;
    const startedAtMs = Date.now();
    const timer = window.setTimeout(() => {
      if (phase === BannerPhase.Leaving) {
        onFinishLeaving(bannerId);
        return;
      }
      onStartLeaving();
    }, phaseClock.remainingMs);

    return () => {
      window.clearTimeout(timer);
      phaseClock.remainingMs = Math.max(
        0,
        phaseClock.remainingMs - (Date.now() - startedAtMs),
      );
    };
  }, [bannerId, onFinishLeaving, onStartLeaving, phase, timerPlayback]);
}
