import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type RefObject,
} from 'react';
import {
  ParticleEffectMode,
  startBannerParticleEffect,
  type BannerParticleController,
  type ParticleEffectConfig,
} from './bannerParticleAnimator';
import type { AchievementRarity } from './rarityPalette';

export const BannerPhase = {
  Visible: 'visible',
  Leaving: 'leaving',
} as const;
export type BannerPhase = (typeof BannerPhase)[keyof typeof BannerPhase];

export const BannerPlayback = {
  Playing: 'playing',
  Paused: 'paused',
} as const;
export type BannerPlayback =
  (typeof BannerPlayback)[keyof typeof BannerPlayback];

export const BANNER_EXIT_MS = 1100;

const BANNER_DISPLAY_MS = 4500;
const BANNER_STAGGER_MS = BANNER_EXIT_MS + 40;

interface UseBannerCardLifecycleOptions {
  bannerId: number;
  rarity: AchievementRarity;
  slotIndex: number;
  playback: BannerPlayback;
  onRemove: (id: number) => void;
}

export function useBannerCardLifecycle({
  bannerId,
  rarity,
  slotIndex,
  playback,
  onRemove,
}: UseBannerCardLifecycleOptions) {
  const [phase, setPhase] = useState<BannerPhase>(BannerPhase.Visible);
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

function useInteractionHold(playback: BannerPlayback) {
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

function useBannerPhaseTimer({
  bannerId,
  initialDelayMs,
  phase,
  timerPlayback,
  onStartLeaving,
  onFinishLeaving,
}: {
  bannerId: number;
  initialDelayMs: number;
  phase: BannerPhase;
  timerPlayback: BannerPlayback;
  onStartLeaving: () => void;
  onFinishLeaving: (id: number) => void;
}) {
  const clockRef = useRef<{ phase: BannerPhase; remainingMs: number }>({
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

function useBannerParticleEffect({
  cardRef,
  trailCanvasRef,
  rarity,
  phase,
  playback,
}: {
  cardRef: RefObject<HTMLDivElement | null>;
  trailCanvasRef: RefObject<HTMLCanvasElement | null>;
  rarity: AchievementRarity;
  phase: BannerPhase;
  playback: BannerPlayback;
}) {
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

function useSubtreeAnimationPause(
  rowRef: RefObject<HTMLDivElement | null>,
  playback: BannerPlayback,
  phase: BannerPhase,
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
