import { useEffect, useState, type FocusEvent } from 'react';
import { BannerPlayback } from '../constants';
import type { BannerPlayback as BannerPlaybackType } from '../types';

/** Tracks pointer/focus holds, clearing them when playback pauses and releasing touch on window pointerup. */
export function useInteractionHold(playback: BannerPlaybackType) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const isPaused = playback === BannerPlayback.Paused;

  // Paused banners miss mouseleave/blur events, so clear holds explicitly.
  useEffect(() => {
    if (!isPaused) return;
    setHovered(false);
    setFocused(false);
    setPressed(false);
  }, [isPaused]);

  useEffect(() => {
    if (!pressed) return;
    const release = () => setPressed(false);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, [pressed]);

  const interactionHandlers = {
    onMouseEnter: () => setHovered(true),
    onMouseLeave: () => setHovered(false),
    onFocusCapture: () => setFocused(true),
    onBlurCapture: (event: FocusEvent<HTMLDivElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget)) {
        setFocused(false);
      }
    },
    onPointerDown: () => setPressed(true),
    onPointerUp: () => setPressed(false),
    onPointerCancel: () => setPressed(false),
  };

  return {
    isHeld: hovered || focused || pressed,
    interactionHandlers,
  };
}
