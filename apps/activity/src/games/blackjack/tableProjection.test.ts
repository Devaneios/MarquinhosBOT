import { expect, it } from 'bun:test';
import { project, ringPath } from './tableProjection';

it('projects the same point from either hand or the centre of the table', () => {
  for (const dx of [-240, 0, 240]) {
    const anchor = project(0, 360, dx, -170);
    const corner = project(anchor.x, anchor.y, 32, 47);
    const direct = project(0, 360, dx + 32, -123);
    expect(corner.x).toBeCloseTo(direct.x, 8);
    expect(corner.y).toBeCloseTo(direct.y, 8);
  }
});
it('foreshortens the far edge and keeps chip markings on the same plane', () => {
  const far = project(0, 360, 32, -47);
  const near = project(0, 360, 32, 47);
  expect(near.x).toBeGreaterThan(far.x);
  expect(near.y).toBeGreaterThan(far.y);
  const ring = ringPath(-90, 453, 26);
  const edge = project(-90, 453, 0, 26);
  expect(ring[32]).toBeCloseTo(edge.x + 90);
  expect(ring[33]).toBeCloseTo(edge.y - 453);
});
