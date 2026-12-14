import { ranks, suits } from '@marquinhos/contracts/activity/games/blackjack';
import { Container, Graphics, Text } from 'pixi.js';
import { project, scaleAt } from './tableProjection';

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
  // Sample each cross-section in table space, then project. The rail closest
  // to the player has a vertical lip below the playing surface.
  function curve(y: number, bend: number) {
    const half = c / scaleAt(y);
    const path: number[] = [];
    for (let i = -48; i <= 48; i++) {
      const u = i / 40;
      const p = project(0, y, half * u, -bend * u * u);
      if (Math.abs(p.x) < c) path.push(c + p.x, p.y);
    }
    const edgeY =
      path[1]! + ((path[3]! - path[1]!) * -path[0]!) / (path[2]! - path[0]!);
    return [0, edgeY, ...path, w, edgeY];
  }
  const bend = Math.min(68, w * 0.105);
  // Back edge and bevel are painted from back to front.
  function surface(back: number, front: number, color: number, drop = 0) {
    const near = curve(front, bend);
    for (let i = 1; i < near.length; i += 2) near[i]! += drop;
    const far = curve(back, bend * 1.5),
      outline = [...far];
    for (let i = near.length - 2; i >= 0; i -= 2)
      outline.push(near[i]!, near[i + 1]!);
    g.poly(outline).fill(color);
  }
  for (const [back, front, color, drop] of [
    [128, 530, ink, 29],
    [131, 530, 0x49202c, 24],
    [134, 530, 0x80362e, 14],
    [136, 530, 0x281626, 7],
    [138, 530, 0xc26837, 0],
    [142, 526, 0xfab963, 0],
    [146, 521, 0x9f4730, 0],
    [153, 516, 0x47202a, 0],
    [157, 513, 0x09252e, 0],
    [163, 509, 0x0a413f, 0],
    [170, 505, 0x10554b, 0],
  ] as const)
    surface(back, front, color, drop);
  function line(y: number, b: number, alpha: number, width: number) {
    g.poly(curve(y, b), false).stroke({ color: 0xf3c679, alpha, width });
  }
  line(175, bend * 1.5, 0.65, 1.4);
  line(501, bend, 0.7, 2);
  for (let z = -405; z < 130; z += 15) {
    for (let x = -Math.ceil(c / 8) * 12; x <= c * 1.5; x += 12) {
      const p = project(0, 360, x, z);
      if (Math.abs(p.x) > c || p.y < 179 || p.y > 492 - bend * (p.x / c) ** 2)
        continue;
      const size = scaleAt(p.y);
      g.rect(c + p.x, p.y, 2 * size, size).fill({
        color: 0x072636,
        alpha: 0.32,
      });
    }
  }
  for (const y of [293, 298, 429, 434]) line(y, bend * 1.35, 0.34, 1.5);
  // Radial card positions, with their long sides pointing towards the dealer.
  for (const side of [-1, 1])
    for (let i = 1; i <= 5; i++) {
      const angle = side * (0.155 + (i - 1) * 0.119);
      const path: number[] = [];
      for (const [x, z] of [
        [-39, -55],
        [39, -55],
        [39, 55],
        [-39, 55],
      ] as const) {
        const p = project(
          0,
          360,
          x * Math.cos(angle) + (z + 955) * Math.sin(angle),
          (z + 955) * Math.cos(angle) - x * Math.sin(angle) - 955,
        );
        path.push(c + p.x, p.y);
      }
      if (path.some((n, j) => (j % 2 === 0 ? n < 0 || n > w : n < 299)))
        continue;
      g.poly(path).stroke({ color: 0xb2d59d, width: 2, alpha: 0.21 });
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
  g.roundRect(-28, -34, 58, 78, 5).fill({ color: 0x041c24, alpha: 0.65 });
  g.roundRect(-27, -35, 54, 76, 4).fill(0xb78f7a);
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
  label(parent, rank, -16, -25, 22, color, 19);
  label(parent, suits[s]!, -16, -8, 15, color);
  label(parent, suits[s]!, 4, 4, 32, color);
  label(parent, rank, 16, 26, 20, color, 18).rotation = Math.PI;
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
