import type { CSSProperties } from 'react';
import { BANNER_EXIT_MS } from './constants';
import { ACHIEVEMENT_RARITY_PALETTES } from './rarityPalette';
import type {
  AchievementRarity,
  BannerCardStyle,
  BannerRowStyle,
} from './types';

export const PAUSED_BANNERS_STYLE: CSSProperties = { visibility: 'hidden' };

const PARKED_ROW_STYLE: CSSProperties = {
  position: 'absolute',
  width: '100%',
  visibility: 'hidden',
  pointerEvents: 'none',
};

export const BANNER_CLASS_NAMES = {
  icon: 'achievement-banner-icon notch-4',
  body: 'min-w-0',
  title:
    'achievement-banner-title font-pixel text-[9px] uppercase tracking-[0.06em]',
  name: 'truncate text-sm font-semibold text-marquinhos-text',
  reward: 'achievement-banner-xp font-pixel text-[9px]',
  action: 'text-xs underline underline-offset-2 text-marquinhos-accent',
  dismiss:
    'notch-4 h-6 w-6 self-start text-[10px] text-marquinhos-text-dim hover:bg-white/10 hover:text-marquinhos-text',
};

export function getBannerRowStyle(isParked: boolean): BannerRowStyle {
  return {
    '--banner-exit-time': `${BANNER_EXIT_MS}ms`,
    ...(isParked ? PARKED_ROW_STYLE : undefined),
  };
}

export function getBannerCardStyle(rarity: AchievementRarity): BannerCardStyle {
  const palette = ACHIEVEMENT_RARITY_PALETTES[rarity];
  return {
    '--banner-rarity-color': palette.base,
    '--banner-rarity-highlight': palette.highlight,
    '--banner-rarity-shadow': palette.shadow,
    '--banner-rarity-deep': palette.deep,
  };
}
