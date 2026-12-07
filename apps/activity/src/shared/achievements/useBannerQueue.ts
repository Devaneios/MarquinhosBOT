import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AchievementRarity } from './rarityPalette';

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

const DESKTOP_MEDIA_QUERY = '(min-width: 640px)';
const DESKTOP_SLOT_LIMIT = 3;
const MOBILE_SLOT_LIMIT = 2;

export function useBannerQueue() {
  const nextIdRef = useRef(0);
  const [queue, setQueue] = useState<QueuedBanner[]>([]);
  const [visibleIds, setVisibleIds] = useState<number[]>([]);
  const [pauseOwners, setPauseOwners] = useState(0);
  const slotLimit = useResponsiveSlotLimit();
  const isPaused = pauseOwners > 0;

  useEffect(() => {
    if (isPaused) return;
    setVisibleIds((current) => reconcileVisibleIds(current, queue, slotLimit));
  }, [isPaused, queue, slotLimit]);

  const publish = useCallback((achievements: AchievementBanner[]) => {
    const added = achievements.map((achievement) => ({
      ...achievement,
      id: nextIdRef.current++,
    }));
    setQueue((current) => [...current, ...added]);
  }, []);

  const remove = useCallback((id: number) => {
    setQueue((current) => current.filter((banner) => banner.id !== id));
  }, []);

  const acquirePause = useCallback(() => {
    setPauseOwners((count) => count + 1);
    return () => setPauseOwners((count) => count - 1);
  }, []);

  const bannerById = new Map(queue.map((banner) => [banner.id, banner]));
  const visibleSlots: BannerSlot[] = [];
  for (const [slotIndex, id] of visibleIds.entries()) {
    const banner = bannerById.get(id);
    if (!banner) continue;
    visibleSlots.push({
      banner,
      slotIndex,
      isParked: slotIndex >= slotLimit,
    });
  }

  return { visibleSlots, isPaused, publish, remove, acquirePause };
}

function getSlotLimit(media: MediaQueryList): number {
  return media.matches ? DESKTOP_SLOT_LIMIT : MOBILE_SLOT_LIMIT;
}

function useResponsiveSlotLimit(): number {
  const [slotLimit, setSlotLimit] = useState(() =>
    getSlotLimit(window.matchMedia(DESKTOP_MEDIA_QUERY)),
  );

  useEffect(() => {
    const media = window.matchMedia(DESKTOP_MEDIA_QUERY);
    const update = () => setSlotLimit(getSlotLimit(media));
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, []);

  return slotLimit;
}

// Keep overflow banners mounted so they can be parked instead of losing timer state.
function reconcileVisibleIds(
  currentIds: number[],
  queue: QueuedBanner[],
  slotLimit: number,
): number[] {
  const queuedIds = new Set(queue.map((banner) => banner.id));
  const nextIds = currentIds.filter((id) => queuedIds.has(id));
  const visibleSet = new Set(nextIds);

  for (const banner of queue) {
    if (nextIds.length >= slotLimit) break;
    if (visibleSet.has(banner.id)) continue;
    nextIds.push(banner.id);
    visibleSet.add(banner.id);
  }

  const unchanged =
    nextIds.length === currentIds.length &&
    nextIds.every((id, index) => id === currentIds[index]);
  return unchanged ? currentIds : nextIds;
}
