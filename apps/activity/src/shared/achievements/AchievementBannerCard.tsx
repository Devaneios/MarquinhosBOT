import {
  BANNER_CLASS_NAMES,
  getBannerCardStyle,
  getBannerRowStyle,
} from './bannerStyles';
import { BannerPhase } from './constants';
import { useBannerCardLifecycle } from './hooks/useBannerCardLifecycle';
import type { AchievementBannerCardProps } from './types';

export function AchievementBannerCard({
  banner,
  slotIndex,
  playback,
  isParked,
  onRemove,
}: AchievementBannerCardProps) {
  const {
    phase,
    rowRef,
    cardRef,
    trailCanvasRef,
    interactionHandlers,
    dismiss,
  } = useBannerCardLifecycle({
    bannerId: banner.id,
    rarity: banner.rarity,
    slotIndex,
    playback,
    onRemove,
  });

  const isLeaving = phase === BannerPhase.Leaving;

  return (
    <div
      ref={rowRef}
      className="achievement-banner-row"
      data-leaving={isLeaving}
      data-parked={isParked}
      inert={isParked}
      aria-hidden={isParked}
      style={getBannerRowStyle(isParked)}
      {...interactionHandlers}
    >
      <div className="achievement-banner-slot">
        <div
          className="achievement-banner-motion"
          inert={isLeaving}
          aria-hidden={isLeaving}
        >
          <div className="achievement-banner-surface">
            <canvas
              ref={trailCanvasRef}
              className="achievement-banner-trail"
              aria-hidden="true"
            />
            <div
              ref={cardRef}
              className="achievement-banner"
              style={getBannerCardStyle(banner.rarity)}
            >
              <div aria-hidden="true" className={BANNER_CLASS_NAMES.icon}>
                {banner.icon}
              </div>
              <div role="status" className={BANNER_CLASS_NAMES.body}>
                <p className={BANNER_CLASS_NAMES.title}>{banner.title}</p>
                <p className={BANNER_CLASS_NAMES.name} title={banner.name}>
                  {banner.name}
                </p>
                <p className={BANNER_CLASS_NAMES.reward}>{banner.reward}</p>
                {banner.action && (
                  <button
                    type="button"
                    className={BANNER_CLASS_NAMES.action}
                    onClick={banner.action.onClick}
                  >
                    {banner.action.label}
                  </button>
                )}
              </div>
              <button
                type="button"
                aria-label={banner.dismissLabel}
                className={BANNER_CLASS_NAMES.dismiss}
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
