import { icons } from '../../penpot';
export type IconName = keyof typeof icons;
/** Decorative unless a standalone accessible label is supplied. */
export function Icon({
  name,
  label,
  size = 20,
}: {
  name: IconName;
  label?: string;
  size?: number;
}) {
  return (
    <svg
      aria-hidden={!label}
      role={label ? 'img' : undefined}
      aria-label={label}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="currentColor"
      shapeRendering="crispEdges"
    >
      <path d={icons[name]} />
    </svg>
  );
}
