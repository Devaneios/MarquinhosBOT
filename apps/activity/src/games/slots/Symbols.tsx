import { hrefFor, names } from '@/shared/slotSymbols';
import { useTranslation } from 'react-i18next';
import type { Icon } from './motion';
export function PrizeIcons({ icon }: { icon: Icon }) {
  return <ReelIcons icons={[icon, icon, icon]} />;
}
export function ReelIcons({ icons }: { icons: readonly Icon[] }) {
  const { t } = useTranslation('games');
  return (
    <svg
      width="78"
      height="24"
      viewBox="0 0 78 24"
      role="img"
      aria-label={
        icons.every((icon) => icon === icons[0])
          ? t('slots.three', { icon: names[icons[0]!] })
          : icons.map((icon) => names[icon]).join(' · ')
      }
      shapeRendering="crispEdges"
    >
      {icons.map((icon, index) => (
        <use key={index} x={index * 27} href={hrefFor(icon)} />
      ))}
    </svg>
  );
}
