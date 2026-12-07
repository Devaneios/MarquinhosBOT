import { useLayoutEffect, useRef, type RefObject } from 'react';
import { BannerPlayback } from '../constants';
import type {
  BannerPhase as BannerPhaseType,
  BannerPlayback as BannerPlaybackType,
} from '../types';

/** Pauses running native subtree animations and resumes only the animations this hook paused. */
export function useSubtreeAnimationPause(
  rowRef: RefObject<HTMLDivElement | null>,
  playback: BannerPlaybackType,
  phase: BannerPhaseType,
) {
  const pausedAnimationsRef = useRef<Animation[]>([]);

  useLayoutEffect(() => {
    if (playback === BannerPlayback.Paused) {
      const running =
        rowRef.current
          ?.getAnimations({ subtree: true })
          .filter((animation) => animation.playState === 'running') ?? [];
      for (const animation of running) animation.pause();
      pausedAnimationsRef.current.push(...running);
      return;
    }

    for (const animation of pausedAnimationsRef.current) animation.play();
    pausedAnimationsRef.current = [];
  }, [playback, phase, rowRef]);
}
