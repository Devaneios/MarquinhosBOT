import type { WordleAchievementStatus } from '@marquinhos/contracts/wordle';
import type { CSSProperties, ReactNode, RefObject } from 'react';
import type {
  BannerPhase,
  BannerPlayback,
  ParticleEffectMode,
} from './constants';

export type AchievementRarity = WordleAchievementStatus['rarity'];

export interface AchievementBanner {
  title: string;
  name: string;
  reward: string;
  rarity: AchievementRarity;
  dismissLabel: string;
  icon: ReactNode;
  action?: { label: string; onClick: () => void };
}

export interface QueuedBanner extends AchievementBanner {
  id: number;
}

export interface BannerSlot {
  banner: QueuedBanner;
  slotIndex: number;
  isParked: boolean;
}

export interface AchievementBannerCardProps {
  banner: QueuedBanner;
  slotIndex: number;
  playback: BannerPlayback;
  isParked: boolean;
  onRemove: (id: number) => void;
}

export type BannerPhase = (typeof BannerPhase)[keyof typeof BannerPhase];

export type BannerPlayback =
  (typeof BannerPlayback)[keyof typeof BannerPlayback];

export interface UseBannerCardLifecycleOptions {
  bannerId: number;
  rarity: AchievementRarity;
  slotIndex: number;
  playback: BannerPlayback;
  onRemove: (id: number) => void;
}

export type ParticleEffectMode =
  (typeof ParticleEffectMode)[keyof typeof ParticleEffectMode];

export type ParticleEffectConfig =
  | { mode: typeof ParticleEffectMode.IdleSparks; rarity: AchievementRarity }
  | {
      mode: typeof ParticleEffectMode.Dissolve;
      rarity: AchievementRarity;
      durationMs: number;
    };

export interface Dimensions {
  width: number;
  height: number;
}

export interface ParticleFragment {
  x: number;
  y: number;
  width: number;
  height: number;
  releaseMs: number;
  lifetimeMs: number;
  displacementX: number;
  displacementY: number;
  gravity: number;
  color: string;
  cutoutPath: string;
}

export interface CellGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
  distanceFromSide: number;
  distanceFromTopOrBottom: number;
}

export interface BannerParticleController {
  pause(): void;
  resume(): void;
  stop(): void;
}

export interface BannerClock {
  phase: BannerPhase;
  remainingMs: number;
}

export interface BannerPhaseTimerOptions {
  bannerId: number;
  initialDelayMs: number;
  phase: BannerPhase;
  timerPlayback: BannerPlayback;
  onStartLeaving: () => void;
  onFinishLeaving: (id: number) => void;
}

export interface BannerParticleEffectOptions {
  cardRef: RefObject<HTMLDivElement | null>;
  trailCanvasRef: RefObject<HTMLCanvasElement | null>;
  rarity: AchievementRarity;
  phase: BannerPhase;
  playback: BannerPlayback;
}

export type BannerRowStyle = CSSProperties & { '--banner-exit-time': string };
export type BannerCardStyle = CSSProperties & {
  '--banner-rarity-color': string;
  '--banner-rarity-highlight': string;
  '--banner-rarity-shadow': string;
  '--banner-rarity-deep': string;
};
