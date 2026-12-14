import { ranks, suits } from '@marquinhos/contracts/activity/games/blackjack';
import {
  Assets,
  Container,
  Graphics,
  Rectangle,
  Sprite,
  Text,
  Texture,
} from 'pixi.js';

const frames = new Map<string, Texture>();
const sheets = ['table', 'cards', 'chips'] as const;

/** Load the three 3×2 sheets once, sharing their sources across scene rebuilds. */
export async function loadTableArt() {
  await Promise.all(
    sheets.map(async (sheet) => {
      const source = (
        await Assets.load<Texture>('/blackjack-' + sheet + '.webp')
      ).source;
      source.scaleMode = 'nearest';
      const cell = source.width / 3;
      for (let i = 0; i < 6; i++) {
        const key = sheet + i;
        if (!frames.has(key))
          frames.set(
            key,
            new Texture({
              source,
              frame: new Rectangle(
                (i % 3) * cell,
                Math.floor(i / 3) * cell,
                cell,
                cell,
              ),
            }),
          );
      }
    }),
  );
}

/** Position a full sheet cell by its centre, including transparent padding. */
export function sprite(
  parent: Container,
  sheet: (typeof sheets)[number],
  index: number,
  x: number,
  y: number,
  width: number,
  height = width,
) {
  const node = parent.addChild(new Sprite(frames.get(sheet + index)));
  node.anchor.set(0.5);
  node.position.set(x, y);
  node.setSize(width, height);
  return node;
}

export const ink = 0x211329,
  gold = 0xffd171,
  cream = 0xfff2ce;
export function group(parent: Container, x = 0, y = 0) {
  const node = parent.addChild(new Container());
  node.position.set(x, y);
  return node;
}
export function draw(parent: Container) {
  return parent.addChild(new Graphics());
}
export function label(
  parent: Container,
  text: string,
  x: number,
  y: number,
  size = 15,
  color = cream,
  max = Infinity,
  wrap = false,
) {
  const node = parent.addChild(
    new Text({
      text,
      resolution: 2,
      style: {
        fontFamily: 'monospace',
        fontWeight: 'bold',
        fontSize: size,
        fill: color,
        align: 'center',
        wordWrap: wrap,
        wordWrapWidth: max,
      },
    }),
  );
  node.anchor.set(0.5);
  node.position.set(x, y);
  node.scale.set(Math.min(1, max / node.width, wrap ? 42 / node.height : 1));
  return node;
}
export function felt(parent: Container, w: number) {
  const g = draw(parent),
    c = w / 2;
  // Recessed wood panelling behind the dealer.
  g.rect(0, 0, w, 175).fill(0x190f25);
  for (let x = (c % 46) - 46; x < w; x += 46) {
    g.rect(x, 0, 43, 149).fill(0x32172e);
    g.rect(x + 3, 0, 36, 149).fill(0x462035);
    g.rect(x + 7, 0, 26, 149).fill(0x35182d);
    g.rect(x + 9, 0, 3, 149).fill(0x552336);
  }
  for (let i = 0; i < 9; i++)
    g.rect(0, 8 * i, w, 8).fill({ color: 0x100e21, alpha: 0.86 - i * 0.09 });
  g.rect(0, 76, w, 42).fill({ color: 0x140e20, alpha: 0.66 });

  // Keep the playable centre clear even when the side rails fall outside the viewport.
  const span = Math.max(810, w * 1.32);
  sprite(parent, 'table', 0, c, 377, span, 1120);
  sprite(parent, 'table', 1, c, 365, span, 990);
  const offset = Math.min(c - 49, 244);
  sprite(parent, 'table', 3, c - offset, 148, 82);
  sprite(parent, 'table', 4, c, 159, 77);
  sprite(parent, 'table', 2, c + offset, 146, 78);
}

const chipIndex: Record<number, number> = { 1: 0, 5: 1, 20: 2, 10: 3, 50: 4 };
export function chip(parent: Container, value: number | string, color: number) {
  const index = typeof value === 'number' ? chipIndex[value] : undefined;
  sprite(parent, 'chips', 5, 0, 5, 78, 92).alpha = 0.55;
  const face = sprite(parent, 'chips', index ?? 0, 0, 0, 78, 96);
  if (index === undefined) face.tint = color;
  label(parent, String(value), 0, -2, 19, index === 0 ? ink : 0xffffff, 33);
}

export function card(parent: Container, id: number) {
  draw(parent)
    .roundRect(-28, -34, 58, 78, 5)
    .fill({ color: 0x041c24, alpha: 0.65 });
  sprite(parent, 'cards', id < 0 ? 1 : 0, 0, 0, 94, 98);
  if (id < 0) return;
  const s = Math.floor(id / 13),
    color = s === 1 || s === 2 ? 0xca2941 : ink;
  const rank = ranks[id % 13]!;
  label(parent, rank, -14, -23, 22, color, 19);
  label(parent, suits[s]!, -15, -6, 16, color);
  sprite(parent, 'cards', [4, 2, 3, 5][s]!, 6, 1, 64);
  label(parent, rank, 14, 23, 20, color, 18).rotation = Math.PI;
}
export function palm(parent: Container) {
  const g = draw(parent);
  g.svg(`<svg viewBox="0 0 24 24">
<path                       fill="#241727"
                      d="M4 11V4h4V1h4V0h4v3h4v14h-2v3h-2v3H8v-3H6v-2H4v-2H2v-3H0V9h3v2z"
                    />
                    <path
                      fill="#ffe4a1"
                      d="M5 5h2v7h2V2h2v9h2V1h2v10h2V4h2v12h-2v3h-2v2H9v-2H7v-2H5v-2H3v-3H1v-2h2v2h2z"
                    />
                    <path fill="#be7039" d="M8 14h7v1H9v2H8zm2 5h5v2h-5z" />
                  </svg>`);
  g.scale.set(2);
  g.position.set(-20, -24);
}

const colors: Record<number, number> = {
  1: 0x968495,
  5: 0xde4255,
  10: 0x318adf,
  20: 0x35b789,
  50: 0x9859d6,
  100: 0x443c63,
  500: 0xcf549d,
  1000: 0xee9b25,
};
/** Compress repeated high denominations into a counted layer for large balances. */
export function pile(
  parent: Container,
  layers: { value: number; count: number }[],
  paint: (node: Container, value: number, color: number, size: number) => void,
) {
  for (const child of parent.removeChildren())
    child.destroy({ children: true });
  const height = layers.reduce((sum, l) => sum + Math.min(6, l.count), 0);
  let y = 0;
  for (const { value, count } of layers) {
    for (let i = 0; i < Math.min(count, 6); i++) {
      const token = group(parent, 0, y);

      const size = 0.9 + Math.log10(value) * 0.05;
      paint(token, value, colors[value]!, size * 0.91);
      y -= Math.min(5, 36 / height);
    }
    if (count > 6) label(parent, '×' + count, 39, y + 8, 12, cream, 45);
  }
}
