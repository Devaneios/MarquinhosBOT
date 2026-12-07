import { useCallback, useRef, useState } from 'react';
import { BANNER_STAGGER_MS, BannerPhase, BannerPlayback } from '../constants';
import type {
  BannerPhase as BannerPhaseType,
  UseBannerCardLifecycleOptions,
} from '../types';
import { useBannerParticleEffect } from './useBannerParticleEffect';
import { useBannerPhaseTimer } from './useBannerPhaseTimer';
import { useInteractionHold } from './useInteractionHold';
import { useSubtreeAnimationPause } from './useSubtreeAnimationPause';

/** Owns the card refs, phase and effects for its mounted lifetime; preserves remaining time while paused. */
export function useBannerCardLifecycle({
  bannerId,
  rarity,
  slotIndex,
  playback,
  onRemove,
}: UseBannerCardLifecycleOptions) {
  const [phase, setPhase] = useState<BannerPhaseType>(BannerPhase.Visible);
  const rowRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const trailCanvasRef = useRef<HTMLCanvasElement>(null);

  const { isHeld, interactionHandlers } = useInteractionHold(playback);

  const shouldPauseTimer =
    playback === BannerPlayback.Paused ||
    (phase === BannerPhase.Visible && isHeld);
  const timerPlayback = shouldPauseTimer
    ? BannerPlayback.Paused
    : BannerPlayback.Playing;

  const dismiss = useCallback(() => {
    setPhase(BannerPhase.Leaving);
  }, []);

  useBannerPhaseTimer({
    bannerId,
    initialDelayMs: slotIndex * BANNER_STAGGER_MS,
    phase,
    timerPlayback,
    onStartLeaving: dismiss,
    onFinishLeaving: onRemove,
  });

  useBannerParticleEffect({
    cardRef,
    trailCanvasRef,
    rarity,
    phase,
    playback,
  });

  useSubtreeAnimationPause(rowRef, playback, phase);

  return {
    phase,
    rowRef,
    cardRef,
    trailCanvasRef,
    interactionHandlers,
    dismiss,
  };
}
