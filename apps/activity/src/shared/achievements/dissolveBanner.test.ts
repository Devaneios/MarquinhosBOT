import { afterEach, expect, it, spyOn } from 'bun:test';
import { animateBannerPixels } from './dissolveBanner';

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
  const animation = animateBannerPixels(banner, canvas, 1100, 'rare');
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
  animation.setPaused(true);
  expect(frames.size).toBe(0);
  drawAt(30200);
  expect(banner.style.clipPath).toBe(pausedCutouts);
  animation.setPaused(false);
  drawAt(30450);
  const resumedCutouts = banner.style.clipPath;
  const resumedDraws = [...draws];
  animation.stop();
  expect(frames.size).toBe(0);
  now = 0;
  const uninterrupted = animateBannerPixels(banner, canvas, 1100, 'rare');
  drawAt(450);
  expect(banner.style.clipPath).toBe(resumedCutouts);
  expect(draws).toEqual(resumedDraws);
  uninterrupted?.stop();
});
