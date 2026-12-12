import { hrefFor, names } from '@/shared/slotSymbols';
import type { Icon } from './motion';
export function PrizeIcons({ icon }: { icon: Icon }) {
  return (
    <svg
      width="78"
      height="24"
      viewBox="0 0 78 24"
      role="img"
      aria-label={'Três · ' + names[icon]}
      shapeRendering="crispEdges"
    >
      {[0, 27, 54].map((x) => (
        <use key={x} x={x} href={hrefFor(icon)} />
      ))}
    </svg>
  );
}
