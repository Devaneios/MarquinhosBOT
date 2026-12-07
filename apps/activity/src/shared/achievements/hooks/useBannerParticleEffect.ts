import { useEffectEvent, useLayoutEffect, useRef } from 'react';
import { startBannerParticleEffect } from '../bannerParticleAnimator';
import {
  BANNER_EXIT_MS,
  BannerPhase,
  BannerPlayback,
  ParticleEffectMode,
} from '../constants';
import type {
  BannerParticleController,
  BannerParticleEffectOptions,
  ParticleEffectConfig,
} from '../types';

/** Owns the canvas effect and ResizeObserver; pauses preserve the playhead and unmount stops the effect. */
export function useBannerParticleEffect({
  cardRef,
  trailCanvasRef,
  rarity,
  phase,
  playback,
}: BannerParticleEffectOptions) {
  const controllerRef = useRef<BannerParticleController | undefined>(undefined);

  const syncInitialPlayback = useEffectEvent(() => {
    if (playback === BannerPlayback.Paused) {
      controllerRef.current?.pause();
    }
  });

  const restartIdleOnResize = useEffectEvent(() => {
    const card = cardRef.current;
    const canvas = trailCanvasRef.current;
    if (
      phase === BannerPhase.Leaving ||
      playback === BannerPlayback.Paused ||
      !card ||
      !canvas
    ) {
      return;
    }

    controllerRef.current?.stop();
    controllerRef.current = startBannerParticleEffect(card, canvas, {
      mode: ParticleEffectMode.IdleSparks,
      rarity,
    });
  });

  useLayoutEffect(() => {
    const card = cardRef.current;
    const canvas = trailCanvasRef.current;
    if (!card || !canvas) return;

    const config: ParticleEffectConfig =
      phase === BannerPhase.Leaving
        ? {
            mode: ParticleEffectMode.Dissolve,
            rarity,
            durationMs: BANNER_EXIT_MS,
          }
        : {
            mode: ParticleEffectMode.IdleSparks,
            rarity,
          };

    controllerRef.current?.stop();
    controllerRef.current = startBannerParticleEffect(card, canvas, config);
    syncInitialPlayback();

    const observer = new ResizeObserver(() => restartIdleOnResize());
    observer.observe(card);

    return () => {
      observer.disconnect();
      controllerRef.current?.stop();
      controllerRef.current = undefined;
    };
  }, [cardRef, phase, rarity, trailCanvasRef]);

  useLayoutEffect(() => {
    if (playback === BannerPlayback.Paused) {
      controllerRef.current?.pause();
      return;
    }
    controllerRef.current?.resume();
  }, [playback, phase]);
}
