import { resourcePath } from '@marquinhos/utils/resources';
import { Column, Image, Row, Style } from '@meonode/canvas';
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

function decoration(name: string, width: number, height: number) {
  const src = `data:image/png;base64,${readFileSync(resourcePath('images', `termo-christmas-${name}.png`)).toString('base64')}`;
  return Image({ src, width, height });
}

/** Adds a decorative border around a game image without changing its content. */
export function christmasGameCard(
  content: CanvasNode,
  width: number,
): CanvasNode {
  return Column({
    width: '100%',
    backgroundColor: '#202238',
    padding: { Vertical: 6 },
    gap: 4,
    children: [
      Row({
        width: '100%',
        justifyContent: Style.Justify.SpaceBetween,
        alignItems: Style.Align.Center,
        children: [
          decoration('bough-left', 28, 28),
          decoration('bough-right', 28, 28),
        ],
      }),
      content,
      Row({
        width: '100%',
        justifyContent: Style.Justify.SpaceBetween,
        alignItems: Style.Align.Center,
        children: [
          decoration('snowflake', 16, 16),
          decoration('snow', Math.min(128, width - 40), 14),
          decoration('snowflake', 16, 16),
        ],
      }),
    ],
  });
}
