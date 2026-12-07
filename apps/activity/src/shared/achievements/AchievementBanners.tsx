import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { animateBannerPixels } from './dissolveBanner';
import {
  ACHIEVEMENT_RARITY_PALETTES,
  type AchievementRarity,
} from './rarityPalette';

interface AchievementBanner {
  title: string;
  name: string;
  reward: string;
  rarity: AchievementRarity;
  dismissLabel: string;
  icon: ReactNode;
  action?: { label: string; onClick: () => void };
}

type Banner = AchievementBanner & { id: number };

const DESKTOP_BANNERS = 3;
const DISPLAY_MS = 4500;
const EXIT_MS = 1100;
const STAGGER_MS = EXIT_MS + 40;

const PublishAchievements = createContext<
  (banners: AchievementBanner[]) => void
>(() => {});

export function useAchievementBanners() {
  return useContext(PublishAchievements);
}

const PauseAchievements = createContext<(paused: boolean) => () => void>(
  () => () => {},
);

/** Freezes the queue and remaining display times while this owner is paused. */
export function useAchievementBannersPaused(paused: boolean) {
  const pause = useContext(PauseAchievements);
  useLayoutEffect(() => pause(paused), [pause, paused]);
}

export function AchievementBanners({ children }: { children: ReactNode }) {
  const nextId = useRef(0);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [pauseOwners, setPauseOwners] = useState(0);
  const [visibleIds, setVisibleIds] = useState<number[]>([]);
  const [limit, setLimit] = useState(() =>
    window.matchMedia('(min-width: 640px)').matches ? DESKTOP_BANNERS : 2,
  );
  const paused = pauseOwners > 0;
  const pause = useCallback((value: boolean) => {
    if (!value) return () => {};
    setPauseOwners((count) => count + 1);
    return () => setPauseOwners((count) => count - 1);
  }, []);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 640px)');
    const update = () => setLimit(media.matches ? DESKTOP_BANNERS : 2);
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (paused) return;
    setVisibleIds((current) => {
      const existing = current.filter((id) =>
        banners.some((banner) => banner.id === id),
      );
      const next = [...existing];
      for (const banner of banners) {
        if (next.length >= limit) break;
        if (!next.includes(banner.id)) next.push(banner.id);
      }
      return next.length === current.length &&
        next.every((id, index) => id === current[index])
        ? current
        : next;
    });
  }, [banners, limit, paused]);
  const publish = useCallback((achievements: AchievementBanner[]) => {
    const added = achievements.map((achievement) => ({
      ...achievement,
      id: nextId.current++,
    }));
    setBanners((current) => [...current, ...added]);
  }, []);
  const remove = useCallback((id: number) => {
    setBanners((current) => current.filter((banner) => banner.id !== id));
  }, []);

  return (
    <PublishAchievements.Provider value={publish}>
      <PauseAchievements.Provider value={pause}>
        {children}
        <div
          className="achievement-banners"
          inert={paused}
          aria-hidden={paused}
          style={{ visibility: paused ? 'hidden' : undefined }}
        >
          {visibleIds
            .map((id, index) => {
              const banner = banners.find((item) => item.id === id);
              return banner ? (
                <AchievementBannerCard
                  key={banner.id}
                  banner={banner}
                  delay={index * STAGGER_MS}
                  paused={paused || index >= limit}
                  hidden={index >= limit}
                  onRemove={remove}
                />
              ) : null;
            })
            .reverse()}
        </div>
      </PauseAchievements.Provider>
    </PublishAchievements.Provider>
  );
}

function AchievementBannerCard({
  banner,
  delay,
  onRemove,
  paused,
  hidden,
}: {
  banner: Banner;
  delay: number;
  onRemove: (id: number) => void;
  paused: boolean;
  hidden: boolean;
}) {
  const palette = ACHIEVEMENT_RARITY_PALETTES[banner.rarity];
  const clock = useRef({ leaving: false, remaining: DISPLAY_MS + delay });
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const timerPaused = paused || (!leaving && (hovered || focused || pressed));
  useEffect(() => {
    if (!paused) return;
    setHovered(false);
    setFocused(false);
    setPressed(false);
  }, [paused]);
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
  const row = useRef<HTMLDivElement>(null);
  const particles = useRef<ReturnType<typeof animateBannerPixels>>(undefined);
  const pausedAnimations = useRef<Animation[]>([]);
  const card = useRef<HTMLDivElement>(null);
  const trail = useRef<HTMLCanvasElement>(null);

  const syncParticlePause = useEffectEvent(() =>
    particles.current?.setPaused(paused),
  );
  const restartIdleParticles = useEffectEvent(() => {
    const bannerElement = card.current;
    const canvas = trail.current;
    if (leaving || paused || !bannerElement || !canvas) return;
    particles.current?.stop();
    particles.current = animateBannerPixels(
      bannerElement,
      canvas,
      null,
      banner.rarity,
    );
  });

  useLayoutEffect(() => {
    const bannerElement = card.current;
    const canvas = trail.current;
    if (!bannerElement || !canvas) return;

    const start = () => {
      particles.current?.stop();
      particles.current = animateBannerPixels(
        bannerElement,
        canvas,
        leaving ? EXIT_MS : null,
        banner.rarity,
      );
      syncParticlePause();
    };
    start();
    const observer = new ResizeObserver(() => restartIdleParticles());
    observer.observe(bannerElement);
    return () => {
      observer.disconnect();
      particles.current?.stop();
      particles.current = undefined;
    };
  }, [banner.rarity, leaving]);

  useLayoutEffect(() => {
    particles.current?.setPaused(paused);
    if (paused) {
      const running =
        row.current
          ?.getAnimations({ subtree: true })
          .filter((animation) => animation.playState === 'running') ?? [];
      for (const animation of running) animation.pause();
      pausedAnimations.current.push(...running);
    } else {
      for (const animation of pausedAnimations.current) animation.play();
      pausedAnimations.current = [];
    }
  }, [paused, leaving]);

  useEffect(() => {
    if (timerPaused) return;
    if (clock.current.leaving !== leaving) {
      clock.current = { leaving, remaining: EXIT_MS };
    }
    const phaseClock = clock.current;
    const started = Date.now();
    const timer = window.setTimeout(() => {
      if (leaving) onRemove(banner.id);
      else {
        setLeaving(true);
      }
    }, phaseClock.remaining);
    return () => {
      window.clearTimeout(timer);
      phaseClock.remaining = Math.max(
        0,
        phaseClock.remaining - (Date.now() - started),
      );
    };
  }, [banner.id, leaving, onRemove, timerPaused]);

  function dismiss() {
    setLeaving(true);
  }

  return (
    <div
      ref={row}
      className="achievement-banner-row"
      data-leaving={leaving}
      data-parked={hidden}
      inert={hidden}
      aria-hidden={hidden}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false);
      }}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      style={{
        '--banner-exit-time': `${EXIT_MS}ms`,
        position: hidden ? 'absolute' : undefined,
        width: hidden ? '100%' : undefined,
        visibility: hidden ? 'hidden' : undefined,
        pointerEvents: hidden ? 'none' : undefined,
      }}
    >
      <div className="achievement-banner-slot">
        <div
          className="achievement-banner-motion"
          inert={leaving}
          aria-hidden={leaving}
        >
          <div className="achievement-banner-surface">
            <canvas
              ref={trail}
              className="achievement-banner-trail"
              aria-hidden="true"
            />
            <div
              ref={card}
              className="achievement-banner"
              style={
                {
                  '--banner-rarity-color': palette.base,
                  '--banner-rarity-highlight': palette.highlight,
                  '--banner-rarity-shadow': palette.shadow,
                  '--banner-rarity-deep': palette.deep,
                } as CSSProperties
              }
            >
              <div
                aria-hidden="true"
                className="achievement-banner-icon notch-4"
              >
                {banner.icon}
              </div>
              <div role="status" className="min-w-0">
                <p className="achievement-banner-title font-pixel text-[9px] uppercase tracking-[0.06em]">
                  {banner.title}
                </p>
                <p
                  className="truncate text-sm font-semibold text-marquinhos-text"
                  title={banner.name}
                >
                  {banner.name}
                </p>
                <p className="achievement-banner-xp font-pixel text-[9px]">
                  {banner.reward}
                </p>
                {banner.action && (
                  <button
                    type="button"
                    className="text-xs underline underline-offset-2 text-marquinhos-accent"
                    onClick={banner.action.onClick}
                  >
                    {banner.action.label}
                  </button>
                )}
              </div>
              <button
                type="button"
                aria-label={banner.dismissLabel}
                className="notch-4 h-6 w-6 self-start text-[10px] text-marquinhos-text-dim hover:bg-white/10 hover:text-marquinhos-text"
                onClick={dismiss}
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
