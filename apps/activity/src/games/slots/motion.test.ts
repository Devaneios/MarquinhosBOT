import { symbols } from '@marquinhos/contracts/activity/games/slots';
import { describe, expect, it } from 'bun:test';
import { defaults, fastMotion, stripIcon, trajectory } from './motion';

describe('mechanical reels', () => {
  it('stops left to right at a fixed cadence independent of render frequency', () => {
    for (const [i, ms] of [3450, 4600, 5750].entries()) {
      const reel = trajectory(i);
      expect(reel.end).toBe(ms);
      expect(reel.sample(40 * i).position).toBe(0);
      expect(reel.sample(100 + 40 * i).position).toBeCloseTo(-0.05);
      expect(reel.sample(500).blur).toBe(8);
      expect(reel.sample(ms - defaults.settle).position).toBeCloseTo(
        reel.steps + 0.03,
      );
      expect(reel.sample(ms + 5000)).toEqual({ position: reel.steps, blur: 0 });
    }
  });
  it('brakes one reel at a time while later reels keep cruising', () => {
    const reels = [0, 1, 2].map((index) => trajectory(index));
    for (const [i, reel] of reels.entries()) {
      const velocity = (ms: number) =>
        reel.sample(ms + 10).position - reel.sample(ms).position;
      let prior = velocity(reel.brake - 10);
      for (
        let ms = reel.brake + 100;
        ms < reel.end - defaults.settle;
        ms += 100
      ) {
        const speed = velocity(ms);
        expect(speed).toBeGreaterThan(0);
        expect(speed).toBeLessThan(prior);
        prior = speed;
      }
      for (const earlier of reels.slice(0, i))
        expect(earlier.sample(reel.brake)).toEqual({
          position: earlier.steps,
          blur: 0,
        });
      for (const later of reels.slice(i + 1)) {
        expect(later.brake).toBeGreaterThanOrEqual(reel.end);
        expect(later.sample(reel.end).blur).toBe(defaults.blur);
      }
    }
  });
  it('preserves the exact central symbol and its neighbours between spins', () => {
    for (const from of symbols)
      for (const to of symbols) {
        const { steps } = trajectory(2);
        for (const offset of [-1, 0, 1]) {
          expect(stripIcon(from, to, steps, offset)).toBe(
            stripIcon(from, from, 0, offset),
          );
          expect(stripIcon(from, to, steps, steps + offset)).toBe(
            stripIcon(to, to, 0, offset),
          );
        }
        expect(stripIcon(from, to, steps, steps)).toBe(to);
      }
  });
  it('has no jumps at the boundaries of the motion phases', () => {
    const reel = trajectory(0);
    for (const t of [100, 400, 2300, 3300, 3450]) {
      const a = reel.sample(t - 0.001);
      const b = reel.sample(t + 0.001);
      expect(a.position).toBeCloseTo(b.position, 4);
      expect(a.blur).toBeCloseTo(b.blur, 4);
    }
  });
});

it('settles fast reels in sequence without overlapping brakes', () => {
  const tracks = [0, 1, 2].map((i) => trajectory(i, fastMotion));
  expect(tracks.map((r) => r.end)).toEqual([950, 1300, 1650]);
  for (const [i, r] of tracks.entries()) {
    if (i) expect(r.brake).toBeGreaterThanOrEqual(tracks[i - 1]!.end);
    expect(r.sample(r.end)).toEqual({ position: r.steps, blur: 0 });
  }
});
