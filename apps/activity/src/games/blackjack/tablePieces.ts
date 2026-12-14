import {
  Container,
  PerspectiveMesh,
  Rectangle,
  type Application,
  type Texture,
} from 'pixi.js';
import { card, chip, label } from './tableArt';
import { project } from './tableProjection';

/** Share each face within one scene. Release its GPU texture when the scene is replaced. */
export function tablePieces(app: Application, root: Container, centre: number) {
  const textures = new Map<string, Texture>();
  function place(
    node: Container,
    key: string,
    width: number,
    height: number,
    size: number,
    paint: (art: Container) => void,
    angle = 0,
  ) {
    let texture = textures.get(key);
    if (!texture) {
      const art = new Container();
      paint(art);
      texture = app.renderer.generateTexture({
        target: art,
        frame: new Rectangle(-width / 2, -height / 2, width, height),
        resolution: 2,
      });
      textures.set(key, texture);
      art.destroy({ children: true });
    }
    const mesh = node.addChild(
      new PerspectiveMesh({ texture, verticesX: 6, verticesY: 8 }),
    );
    let lastX = NaN,
      lastY = NaN;
    function update() {
      let dx = -centre,
        y = 0;
      for (
        let part: Container | null = node;
        part && part !== root;
        part = part.parent
      ) {
        dx += part.x;
        y += part.y;
      }
      if (dx === lastX && y === lastY) return;
      lastX = dx;
      lastY = y;
      const x = (width * size) / 2,
        z = (height * size) / 2;
      const cos = Math.cos(angle),
        sin = Math.sin(angle);
      const corner = (u: number, v: number) =>
        project(dx, y, u * cos + v * sin, v * cos - u * sin);
      const a = corner(-x, -z),
        b = corner(x, -z),
        c = corner(x, z),
        d = corner(-x, z);
      mesh.setCorners(
        a.x - dx,
        a.y - y,
        b.x - dx,
        b.y - y,
        c.x - dx,
        c.y - y,
        d.x - dx,
        d.y - y,
      );
    }
    update();
    mesh.onRender = update;
  }
  return {
    card(node: Container, id: number, angle = 0) {
      place(node, 'card' + id, 60, 88, 1.23, (art) => card(art, id), angle);
    },
    chip(node: Container, value: number | string, color: number, size = 1) {
      place(node, 'chip' + value, 60, 68, size, (art) =>
        chip(art, value, color),
      );
    },
    title(node: Container, w: number) {
      place(node, 'title', 460, 138, Math.min(1.18, w / 400), (art) => {
        for (let i = 0; i < 9; i++) {
          const offset = i - 4;
          const glyph = label(
            art,
            'BLACKJACK'[i]!,
            offset * 48,
            22 - offset ** 2 * 3.1,
            66,
            0xb2cc93,
          );
          glyph.angle = -offset * 6;
        }
      });
    },
    destroy() {
      textures.forEach((t) => t.destroy(true));
    },
  };
}
