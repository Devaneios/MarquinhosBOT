import { afterEach, expect, it, spyOn } from 'bun:test';
import { createHash } from 'node:crypto';
import { startBannerParticleEffect } from './bannerParticleAnimator';
import goldenFrames from './bannerParticleFrames.fixture.json';
import { ParticleEffectMode } from './constants';

const restores: Array<() => void> = [];
afterEach(() => {
  for (const restore of restores.splice(0)) restore();
});

it('resumes the same particle cutouts and positions after a long paused exit', () => {
  let now = 0;
  let nextFrame = 0;
  const frames = new Map<number, FrameRequestCallback>();
  const time = spyOn(performance, 'now').mockImplementation(() => now);
  const raf = spyOn(window, 'requestAnimationFrame').mockImplementation(
    (callback) => {
      frames.set(++nextFrame, callback);
      return nextFrame;
    },
  );
  const cancel = spyOn(window, 'cancelAnimationFrame').mockImplementation(
    (id) => {
      frames.delete(id);
    },
  );
  const media = spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  }));
  restores.push(
    () => time.mockRestore(),
    () => raf.mockRestore(),
    () => cancel.mockRestore(),
    () => media.mockRestore(),
  );
  const draws: number[][] = [];
  const context = {
    setTransform: () => {},
    clearRect: () => {},
    globalAlpha: 1,
    fillStyle: '',
    fillRect: (...args: number[]) => draws.push(args),
  };
  const banner = document.createElement('div');
  Object.defineProperties(banner, {
    offsetWidth: { value: 48 },
    offsetHeight: { value: 48 },
  });
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'getContext', { value: () => context });
  const animation = startBannerParticleEffect(banner, canvas, {
    mode: ParticleEffectMode.Dissolve,
    durationMs: 1100,
    rarity: 'rare',
  });
  if (!animation) throw new Error('Expected a particle animation');
  function drawAt(time: number) {
    now = time;
    const pending = [...frames.values()];
    frames.clear();
    draws.length = 0;
    for (const callback of pending) callback(time);
  }
  drawAt(200);
  const pausedCutouts = banner.style.clipPath;
  animation.pause();
  expect(frames.size).toBe(0);
  drawAt(30200);
  expect(banner.style.clipPath).toBe(pausedCutouts);
  animation.resume();
  drawAt(30450);
  const resumedCutouts = banner.style.clipPath;
  const resumedDraws = [...draws];
  animation.stop();
  expect(frames.size).toBe(0);
  now = 0;
  const uninterrupted = startBannerParticleEffect(banner, canvas, {
    mode: ParticleEffectMode.Dissolve,
    durationMs: 1100,
    rarity: 'rare',
  });
  drawAt(450);
  expect(banner.style.clipPath).toBe(resumedCutouts);
  expect(draws).toEqual(resumedDraws);
  uninterrupted?.stop();
});

// Captured from the pre-extraction renderer at DPR 1; protects the accepted visual.
it('preserves existing particle frames across all rarities and both effect modes', () => {
  let nextFrame = 0;
  const frames = new Map<number, FrameRequestCallback>();
  const time = spyOn(performance, 'now').mockReturnValue(0);
  const raf = spyOn(window, 'requestAnimationFrame').mockImplementation(
    (callback) => {
      frames.set(++nextFrame, callback);
      return nextFrame;
    },
  );
  const cancel = spyOn(window, 'cancelAnimationFrame').mockImplementation(
    (id) => {
      frames.delete(id);
    },
  );
  const media = spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  }));
  restores.push(
    () => time.mockRestore(),
    () => raf.mockRestore(),
    () => cancel.mockRestore(),
    () => media.mockRestore(),
  );
  for (const rarity of ['common', 'rare', 'epic', 'legendary'] as const) {
    for (const duration of [null, 1100]) {
      for (const [width, height] of [
        [316, 96],
        [340, 124],
      ]) {
        const draws: unknown[] = [];
        const context = {
          globalAlpha: 1,
          fillStyle: '',
          setTransform: () => {},
          clearRect: () => {},
          fillRect: (...args: number[]) =>
            draws.push([context.fillStyle, context.globalAlpha, ...args]),
        };
        const banner = document.createElement('div');
        Object.defineProperties(banner, {
          offsetWidth: { value: width },
          offsetHeight: { value: height },
        });
        const canvas = document.createElement('canvas');
        Object.defineProperty(canvas, 'getContext', { value: () => context });
        function capture() {
          const output: unknown[] = [];
          for (const at of [0, 16, 200, 450, 800]) {
            draws.length = 0;
            const callbacks = [...frames.values()];
            frames.clear();
            for (const fn of callbacks) fn(at);
            output.push([banner.style.clipPath, [...draws]]);
          }
          return output;
        }
        const extracted = startBannerParticleEffect(
          banner,
          canvas,
          duration === null
            ? { mode: ParticleEffectMode.IdleSparks, rarity }
            : {
                mode: ParticleEffectMode.Dissolve,
                rarity,
                durationMs: duration,
              },
        );
        const key = `${rarity}/${duration ?? 'idle'}/${width}x${height}`;
        const digest = createHash('sha256')
          .update(JSON.stringify(capture()))
          .digest('hex');
        const expectedFrames: Record<string, string> = goldenFrames;
        expect(digest).toBe(expectedFrames[key]);
        extracted?.stop();
      }
    }
  }
});
