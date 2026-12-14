// Camera looking down onto the table. At the player's hand one unit across
// the felt spans one pixel. Positive depth runs towards the player.
const horizon = -245;
const distance = 360 - horizon;
const pitch = 0.64;

/** Project an offset on the felt relative to an already projected anchor.
 * Both horizontal coordinates are relative to the centre of the table.
 */
export function project(dx: number, y: number, across: number, depth: number) {
  const scale = scaleAt(y);
  const z = 1 - (depth * pitch * scale) / distance;
  return { x: (dx + across * scale) / z, y: horizon + (y - horizon) / z };
}

export function scaleAt(y: number) {
  return (y - horizon) / distance;
}

/** Return local points for a circular marking under the same camera as the chips. */
export function ringPath(dx: number, y: number, radius: number) {
  const path: number[] = [];
  for (let i = 0; i < 64; i++) {
    const angle = (i * Math.PI) / 32;
    const p = project(
      dx,
      y,
      radius * Math.cos(angle),
      radius * Math.sin(angle),
    );
    path.push(p.x - dx, p.y - y);
  }
  return path;
}
