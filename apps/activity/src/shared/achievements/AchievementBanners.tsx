import {
  createContext,
  useContext,
  useLayoutEffect,
  type ReactNode,
} from 'react';
import { AchievementBannerCard } from './AchievementBannerCard';
import { PAUSED_BANNERS_STYLE } from './bannerStyles';
import { BannerPlayback } from './constants';
import type { AchievementBanner } from './types';
import { useBannerQueue } from './useBannerQueue';

const PublishBannersContext = createContext<
  (banners: AchievementBanner[]) => void
>(() => {});

const AcquirePauseContext = createContext<() => () => void>(() => () => {});

export function useAchievementBanners() {
  return useContext(PublishBannersContext);
}

/** Freezes the queue and remaining display times while this owner is paused. */
export function useAchievementBannersPaused(paused: boolean) {
  const acquirePause = useContext(AcquirePauseContext);
  useLayoutEffect(() => {
    if (!paused) return;
    return acquirePause();
  }, [acquirePause, paused]);
}

export function AchievementBanners({ children }: { children: ReactNode }) {
  const { visibleSlots, isPaused, publish, remove, acquirePause } =
    useBannerQueue();

  return (
    <PublishBannersContext.Provider value={publish}>
      <AcquirePauseContext.Provider value={acquirePause}>
        {children}
        <div
          className="achievement-banners"
          inert={isPaused}
          aria-hidden={isPaused}
          style={isPaused ? PAUSED_BANNERS_STYLE : undefined}
        >
          {visibleSlots
            .map(({ banner, slotIndex, isParked }) => (
              <AchievementBannerCard
                key={banner.id}
                banner={banner}
                slotIndex={slotIndex}
                playback={
                  isPaused || isParked
                    ? BannerPlayback.Paused
                    : BannerPlayback.Playing
                }
                isParked={isParked}
                onRemove={remove}
              />
            ))
            .reverse()}
        </div>
      </AcquirePauseContext.Provider>
    </PublishBannersContext.Provider>
  );
}
