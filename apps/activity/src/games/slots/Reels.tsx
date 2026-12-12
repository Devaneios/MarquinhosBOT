import { hrefFor, names } from '@/shared/slotSymbols';
import { useId, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  defaults,
  stripIcon,
  trajectory,
  type Icon,
  type Motion,
} from './motion';

const offsets = [-2, -1, 0, 1, 2];
export interface Spin {
  from: readonly Icon[];
  to: readonly Icon[];
  started: number;
}
export function Reels({
  rest,
  spin,
  highlight = false,
  config = defaults,
}: {
  rest: readonly Icon[];
  spin?: Spin;
  config?: Motion;
  highlight?: boolean;
}) {
  const { t } = useTranslation('games');
  const prefix = useId().replace(/[^a-zA-Z0-9]/g, '');
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!spin || !ref.current) return;
    const machine = ref.current.closest('.slots-live');
    const impacts: Animation[] = [];
    const tracks = Array.from(
      ref.current.querySelectorAll('svg'),
      (root, index) => {
        const motion = trajectory(index, config);
        if (
          machine?.animate &&
          !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        ) {
          const impact = machine.animate(
            [
              { translate: '0 0' },
              { translate: '0 1.6px' },
              { translate: '0 -0.7px' },
              { translate: '0 0' },
            ],
            { duration: 135, delay: motion.end - 90 },
          );
          impact.currentTime = performance.now() - spin.started;
          impacts.push(impact);
        }
        const strip = root.querySelector('g')!;
        const tiles = root.querySelectorAll('use');
        const blur = root.querySelector('feGaussianBlur')!;
        let previous = NaN;
        return (ms: number) => {
          const { position, blur: amount } = motion.sample(ms);
          const pitch = Math.round(position);
          if (previous !== pitch) {
            tiles.forEach((tile, i) =>
              tile.setAttribute(
                'href',
                hrefFor(
                  stripIcon(
                    spin.from[index]!,
                    spin.to[index]!,
                    motion.steps,
                    pitch - offsets[i]!,
                  ),
                ),
              ),
            );
            previous = pitch;
          }
          strip.setAttribute(
            'transform',
            'translate(0 ' + (position - pitch) * 28 + ')',
          );
          blur.setAttribute('stdDeviation', '0 ' + (amount * 0.28).toFixed(2));
          return ms < motion.end;
        };
      },
    );
    let frame = 0;
    function tick() {
      const elapsed = performance.now() - spin!.started;
      let moving = false;
      for (const draw of tracks) if (draw(elapsed)) moving = true;
      if (moving) frame = requestAnimationFrame(tick);
    }
    tick();
    return () => {
      cancelAnimationFrame(frame);
      for (const impact of impacts) impact.cancel();
    };
  }, [spin, config]);
  return (
    <div
      className="slots-reels"
      ref={ref}
      role="img"
      aria-label={
        spin ? t('slots.moving') : rest.map((icon) => names[icon]).join(', ')
      }
    >
      {rest.map((icon, index) => (
        <svg
          key={index}
          data-hit={
            highlight && rest.some((value, i) => i !== index && value === icon)
          }
          viewBox="0 0 30 46"
          aria-hidden="true"
          shapeRendering="crispEdges"
        >
          <defs>
            <filter
              id={prefix + index}
              filterUnits="userSpaceOnUse"
              x="0"
              y="-25"
              width="30"
              height="96"
            >
              <feGaussianBlur stdDeviation="0 0" />
            </filter>
          </defs>
          <g filter={spin ? 'url(#' + prefix + index + ')' : undefined}>
            {offsets.map((offset) => (
              <use
                key={offset}
                x="3"
                y={11 + offset * 28}
                href={hrefFor(stripIcon(icon, icon, 0, -offset))}
              />
            ))}
          </g>
        </svg>
      ))}
      <span aria-hidden="true" />
    </div>
  );
}
