import { ranks, suits } from '@marquinhos/contracts/activity/games/blackjack';
import { Container, Graphics, Text } from 'pixi.js';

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
  const g = draw(parent);
  for (const [inset, color] of [
    [0, ink],
    [3, 0x552637],
    [7, 0xb65b39],
    [10, 0xe59450],
    [13, 0x70332c],
    [18, 0x082832],
    [22, 0x105046],
    [27, 0x126050],
  ] as const) {
    g.roundRect(
      inset,
      126 + inset,
      w - inset * 2,
      433 - inset * 2,
      Math.max(6, 48 - inset),
    ).fill(color);
  }
  g.roundRect(26, 152, w - 52, 381, 22).stroke({ width: 1.5, color: 0xcaa95a });
  for (let x = 40; x < w - 32; x += 18)
    for (let y = 170; y < 527; y += 18)
      g.poly([x, y - 3, x + 2, y, x, y + 3, x - 2, y]).fill({
        color: 0x072531,
        alpha: 0.16,
      });
  for (const x of [w * 0.2, w * 0.8])
    for (const y of [137, 548]) {
      g.circle(x, y, 5)
        .fill(0x633026)
        .circle(x, y - 1, 3)
        .fill(gold);
    }
}
export function chip(parent: Container, value: number | string, color: number) {
  const g = draw(parent);
  g.circle(0, 5, 27)
    .fill(ink)
    .circle(0, 3, 26)
    .fill(color)
    .circle(0, 3, 26)
    .fill({ color: ink, alpha: 0.42 })
    .circle(0, 0, 26)
    .fill(color);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    g.moveTo(20 * Math.cos(a), 20 * Math.sin(a))
      .lineTo(26 * Math.cos(a), 26 * Math.sin(a))
      .stroke({ width: 8, color: cream });
  }
  g.circle(0, 0, 18).fill(ink).stroke({ width: 2, color: cream });
  label(parent, String(value), 0, 0, 17, cream, 31);
}
export function card(parent: Container, id: number) {
  const g = draw(parent);
  g.roundRect(-27, -36, 56, 78, 5).fill({ color: 0x041c24, alpha: 0.65 });
  g.roundRect(-27, -38, 54, 76, 4)
    .fill(0xfff7de)
    .stroke({ width: 2, color: ink });
  if (id < 0) {
    g.rect(-23, -34, 46, 68).fill(0x542867);
    for (let x = -18; x <= 18; x += 9)
      for (let y = -27; y <= 27; y += 9)
        g.poly([x, y - 4, x + 4, y, x, y + 4, x - 4, y]).fill(0xa556c8);
    g.poly([0, -19, 16, 0, 0, 19, -16, 0])
      .fill(ink)
      .stroke({ width: 2, color: gold });
    label(parent, 'M', 0, 0, 20, gold);
    return;
  }
  const s = Math.floor(id / 13),
    color = s === 1 || s === 2 ? 0xca2941 : ink;
  const rank = ranks[id % 13]!;
  label(parent, rank, -16, -25, 19, color, 19);
  label(parent, suits[s]!, -16, -8, 15, color);
  label(parent, suits[s]!, 4, 4, 32, color);
  label(parent, rank, 16, 26, 17, color, 18).rotation = Math.PI;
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
