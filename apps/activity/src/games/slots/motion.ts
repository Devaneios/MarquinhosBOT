import { symbols } from '@marquinhos/contracts/activity/games/slots';

export type Icon = (typeof symbols)[number];
export const defaults = {
  anticipation: 100,
  pull: 0.05,
  acceleration: 300,
  speed: 12,
  cruise: 1900,
  brake: 1000,
  settle: 150,
  overshoot: 0.03,
  blur: 8,
  stagger: 40,
  interval: 1150,
};
export type Motion = typeof defaults;
const ease = (x: number) => x * x * (3 - 2 * x);
// Integral of smoothstep velocity on [0,1].
const distance = (x: number) => x * x * x * (1 - x / 2);

/** Distances in symbol pitches, times in milliseconds. Outcomes never affect timing. */
export function trajectory(index: number, config: Motion = defaults) {
  const c = config;
  const start = index * c.stagger;
  const accelerate = start + c.anticipation;
  const cruise = accelerate + c.acceleration;
  const brake = c.anticipation + c.acceleration + c.cruise + index * c.interval;
  const settle = brake + c.brake;
  const end = settle + c.settle;
  const travel = (c.acceleration + c.brake) / 2 + brake - cruise;
  const steps = Math.round((travel * c.speed) / 1000 - c.pull - c.overshoot);
  // Fit a whole number of pitches without changing any phase duration.
  const rate = (steps + c.pull + c.overshoot) / travel;
  function sample(ms: number) {
    if (ms <= start) return { position: 0, blur: 0 };
    if (ms < accelerate)
      return {
        position: -c.pull * ease((ms - start) / c.anticipation),
        blur: 0,
      };
    if (ms < cruise) {
      const x = (ms - accelerate) / c.acceleration;
      return {
        position: -c.pull + rate * c.acceleration * distance(x),
        blur: c.blur * ease(x),
      };
    }
    if (ms < brake)
      return {
        position: -c.pull + rate * (c.acceleration / 2 + ms - cruise),
        blur: c.blur,
      };
    if (ms < settle) {
      const left = (settle - ms) / c.brake;
      return {
        position: steps + c.overshoot - rate * c.brake * distance(left),
        blur: c.blur * ease(left),
      };
    }
    if (ms < end) {
      const x = (ms - settle) / c.settle;
      return {
        position: steps + c.overshoot * (1 - ease(x)) * Math.cos(Math.PI * x),
        blur: 0,
      };
    }
    return { position: steps, blur: 0 };
  }
  return { steps, brake, end, sample };
}

/** Both ends include the visible neighbours so switching to a resting strip is seamless. */
export function stripIcon(
  from: Icon,
  to: Icon,
  steps: number,
  pitch: number,
): Icon {
  const remaining = steps - pitch;
  const offset =
    remaining <= 3
      ? symbols.indexOf(to) + remaining
      : symbols.indexOf(from) - pitch;
  return symbols[
    ((offset % symbols.length) + symbols.length) % symbols.length
  ]!;
}

export const fastMotion: Motion = {
  ...defaults,
  anticipation: 50,
  acceleration: 150,
  cruise: 400,
  brake: 260,
  settle: 90,
  stagger: 25,
  interval: 350,
  speed: 16,
  blur: 6,
};
