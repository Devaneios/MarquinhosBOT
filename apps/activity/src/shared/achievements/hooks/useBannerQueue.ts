import { useCallback, useEffect, useRef, useState } from 'react';
import type { AchievementBanner, BannerSlot, QueuedBanner } from '../types';
import { useResponsiveSlotLimit } from './useResponsiveSlotLimit';

/** Owns the queue and pause leases; each acquired lease must be released once by its owner. */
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
