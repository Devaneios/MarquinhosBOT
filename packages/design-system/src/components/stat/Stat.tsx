import { type ReactNode } from 'react';
import { variants } from '../../penpot';
import { Icon } from '../icon/Icon';
export function Stat({
  label,
  children,
  unit,
  trend = 'Neutral',
  delta,
}: {
  label: string;
  children: ReactNode;
  unit?: ReactNode;
  trend?: (typeof variants.Stat.Trend)[number];
  delta?: ReactNode;
}) {
  return (
    <div className="mq-stat" data-trend={trend}>
      {label}
      <strong>
        {children}
        {unit && <small>{unit}</small>}
      </strong>
      <span>
        <Icon name={trend === 'Neutral' ? 'Minus' : trend} />
        {delta}
      </span>
    </div>
  );
}
