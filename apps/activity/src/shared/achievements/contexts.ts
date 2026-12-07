import { createContext } from 'react';
import type { AchievementBanner } from './types';

export const PublishBannersContext = createContext<
  (banners: AchievementBanner[]) => void
>(() => {});

export const AcquirePauseContext = createContext<() => () => void>(
  () => () => {},
);
