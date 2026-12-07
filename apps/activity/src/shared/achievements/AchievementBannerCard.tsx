import type { CSSProperties } from 'react';
import { ACHIEVEMENT_RARITY_PALETTES } from './rarityPalette';
import {
  BANNER_EXIT_MS,
  BannerPhase,
  BannerPlayback,
  useBannerCardLifecycle,
} from './useBannerCardLifecycle';
import type { QueuedBanner } from './useBannerQueue';

export { BannerPlayback };

interface AchievementBannerCardProps {
  banner: QueuedBanner;
  slotIndex: number;
  playback: BannerPlayback;
  isParked: boolean;
  onRemove: (id: number) => void;
}

const PARKED_ROW_STYLE: CSSProperties = {
  position: 'absolute',
  width: '100%',
  visibility: 'hidden',
  pointerEvents: 'none',
};

export function AchievementBannerCard({
  banner,
  slotIndex,
  playback,
  isParked,
  onRemove,
}: AchievementBannerCardProps) {
  const palette = ACHIEVEMENT_RARITY_PALETTES[banner.rarity];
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

  const rowStyle = {
    '--banner-exit-time': `${BANNER_EXIT_MS}ms`,
    ...(isParked ? PARKED_ROW_STYLE : undefined),
  } as CSSProperties;

  const cardStyle = {
    '--banner-rarity-color': palette.base,
    '--banner-rarity-highlight': palette.highlight,
    '--banner-rarity-shadow': palette.shadow,
    '--banner-rarity-deep': palette.deep,
  } as CSSProperties;

  return (
    <div
      ref={rowRef}
      className="achievement-banner-row"
      data-leaving={isLeaving}
      data-parked={isParked}
      inert={isParked}
      aria-hidden={isParked}
      style={rowStyle}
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
            <div ref={cardRef} className="achievement-banner" style={cardStyle}>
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
