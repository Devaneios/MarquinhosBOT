import { useContext } from 'react';
import { PublishBannersContext } from '../contexts';

/** Returns the publisher for the nearest banner provider; outside a provider it is a no-op. */
export function useAchievementBanners() {
  return useContext(PublishBannersContext);
}
