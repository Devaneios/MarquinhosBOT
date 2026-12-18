import { resourcePath } from '@marquinhos/utils/resources';
import { Box, Column, Image, Style } from '@meonode/canvas';
import { readFileSync } from 'node:fs';
import type { Theme } from '../../theme';
import type { CanvasNode } from '../../types';

/** Apply the Christmas palette while retaining the caller's typography and spacing. */
export function christmasTheme(theme: Theme): Theme {
  return {
    ...theme,
    colors: {
      ...theme.colors,
      bg: '#202238',
      surface: '#382949',
      card: '#28243b',
      border: '#725482',
      accent: '#F6D365',
    },
  };
}

function sprite(name: string) {
  return `data:image/png;base64,${readFileSync(resourcePath('images', `termo-christmas-${name}.png`)).toString('base64')}`;
}

const branches = [sprite('sprig-left'), sprite('sprig-right')];
const largeBranches = [sprite('large-sprig-left'), sprite('large-sprig-right')];
const bulbs = Array.from({ length: 4 }, (_, i) => sprite(`bulb-${i}`));

/** Match the Activity's hanging wire, with each end tucked behind a branch. */
export function christmasTrim(width: number): CanvasNode {
  const size = width >= 360 ? 64 : Math.min(48, Math.floor(width / 3));
  const pair = size === 64 ? largeBranches : branches;
  const inset = size - 12;
  const span = width - 2 * inset;
  const count = Math.max(1, Math.min(12, Math.floor((width - 2 * size) / 18)));
  const wire = `<svg xmlns="http://www.w3.org/2000/svg" width="${span}" height="14" viewBox="0 0 100 14" preserveAspectRatio="none" shape-rendering="crispEdges"><path d="M0 0 Q50 24 100 0 V2 Q50 26 0 2 Z" fill="#90719F"/></svg>`;
  function place(src: string, Left: number, Top: number, w: number, h: number) {
    return Box({
      positionType: Style.PositionType.Absolute,
      position: { Left, Top },
      children: [Image({ src, width: w, height: h })],
    });
  }
  return Box({
    positionType: Style.PositionType.Absolute,
    position: { Top: -2, Left: -2 },
    width,
    height: size,
    children: [
      place(
        `data:image/svg+xml;base64,${Buffer.from(wire).toString('base64')}`,
        inset,
        8,
        span,
        14,
      ),
      ...Array.from({ length: count }, (_, i) => {
        // Sample the quadratic wire at the center of each bulb.
        const t = (i + 0.5) / count;
        return place(
          bulbs[i % 4],
          Math.round(inset + span * t) - 8,
          5 + Math.round(48 * t * (1 - t)),
          16,
          16,
        );
      }),
      place(pair[0], 0, 0, size, size),
      place(pair[1], width - size, 0, size, size),
    ],
  });
}

/** Keep the frame clear of the grid, including a single guess. */
export function christmasGameCard(
  content: CanvasNode,
  width: number,
): CanvasNode {
  return Column({
    width: '100%',
    backgroundColor: '#202238',
    border: 2,
    borderColor: '#486358',
    padding: { Top: width >= 360 ? 60 : 46, Bottom: 14 },
    alignItems: Style.Align.Center,
    children: [content, christmasTrim(width)],
  });
}
