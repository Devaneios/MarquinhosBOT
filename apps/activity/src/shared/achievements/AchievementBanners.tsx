import type { ReactNode } from 'react';
import { AchievementBannerCard } from './AchievementBannerCard';
import { PAUSED_BANNERS_STYLE } from './bannerStyles';
import { BannerPlayback } from './constants';
import { AcquirePauseContext, PublishBannersContext } from './contexts';
import { useBannerQueue } from './hooks/useBannerQueue';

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
