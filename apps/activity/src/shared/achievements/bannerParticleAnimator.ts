import {
  IDLE_CYCLE_MS,
  ParticleEffectMode,
  createBannerFragments,
  type Dimensions,
  type ParticleEffectConfig,
  type ParticleFragment,
} from './bannerFragments';

export { ParticleEffectMode, type ParticleEffectConfig };

export interface BannerParticleController {
  pause(): void;
  resume(): void;
  stop(): void;
}

const DISSOLVE_CANVAS_PADDING_PX = 88;
const IDLE_CANVAS_PADDING_PX = 64;
const IDLE_MAX_ALPHA = 0.85;

/** Starts one RAF effect; pause/resume retain its playhead and stop releases its clip path.
 * Returns undefined for empty bounds, unavailable canvas, or reduced motion.
 */
export function startBannerParticleEffect(
  banner: HTMLElement,
  trailCanvas: HTMLCanvasElement,
  config: ParticleEffectConfig,
): BannerParticleController | undefined {
  const bounds: Dimensions = {
    width: banner.offsetWidth,
    height: banner.offsetHeight,
  };
  if (bounds.width === 0 || bounds.height === 0) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const context = trailCanvas.getContext('2d');
  if (!context) return;

  const fragments = createBannerFragments(bounds, config);
  if (fragments.length === 0) return;

  const dissolveDurationMs =
    config.mode === ParticleEffectMode.Dissolve ? config.durationMs : null;
  const isDissolve = dissolveDurationMs !== null;
  const padding = isDissolve
    ? DISSOLVE_CANVAS_PADDING_PX
    : IDLE_CANVAS_PADDING_PX;
  const dpr = window.devicePixelRatio || 1;
  const canvasSize = setupTrailCanvas(
    trailCanvas,
    context,
    bounds,
    padding,
    dpr,
  );

  // Fragments share the banner's coordinate space so cutouts align with particles.
  const bannerOutline = `M0 0H${bounds.width}V${bounds.height}H0Z`;
  let startTimeMs = performance.now();
  let pausedAtMs: number | null = null;
  let stopped = false;
  let previousCutouts = '';
  let hasDrawnParticles = false;
  let frameId = 0;

  const draw = (now: number) => {
    const elapsedMs = now - startTimeMs;
    if (dissolveDurationMs !== null && elapsedMs >= dissolveDurationMs) return;

    const playheadMs = isDissolve ? elapsedMs : elapsedMs % IDLE_CYCLE_MS;
    if (hasDrawnParticles) {
      context.clearRect(
        -padding,
        -padding,
        canvasSize.width,
        canvasSize.height,
      );
      hasDrawnParticles = false;
    }

    let cutouts = '';
    for (const fragment of fragments) {
      const ageMs = playheadMs - fragment.releaseMs;
      if (isDissolve && ageMs < 0) break;

      const effectiveAgeMs = ageMs < 0 ? ageMs + IDLE_CYCLE_MS : ageMs;
      const progress = effectiveAgeMs / fragment.lifetimeMs;
      if (isDissolve) cutouts += fragment.cutoutPath;
      if (progress >= 1) continue;

      drawFragment(context, fragment, progress, config.mode, dpr);
      hasDrawnParticles = true;
    }

    if (cutouts !== previousCutouts) {
      banner.style.clipPath = cutouts
        ? `path(evenodd, "${bannerOutline}${cutouts}")`
        : '';
      previousCutouts = cutouts;
    }

    frameId = window.requestAnimationFrame(draw);
  };

  frameId = window.requestAnimationFrame(draw);

  return {
    pause() {
      if (stopped || pausedAtMs !== null) return;
      pausedAtMs = performance.now();
      window.cancelAnimationFrame(frameId);
    },
    resume() {
      if (stopped || pausedAtMs === null) return;
      startTimeMs += performance.now() - pausedAtMs;
      pausedAtMs = null;
      frameId = window.requestAnimationFrame(draw);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      window.cancelAnimationFrame(frameId);
      banner.style.removeProperty('clip-path');
    },
  };
}

function setupTrailCanvas(
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  bounds: Dimensions,
  padding: number,
  dpr: number,
): Dimensions {
  const width = bounds.width + 2 * padding;
  const height = bounds.height + 2 * padding;

  canvas.width = Math.ceil(width * dpr);
  canvas.height = Math.ceil(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  canvas.style.left = `-${padding}px`;
  canvas.style.top = `-${padding}px`;
  context.setTransform(dpr, 0, 0, dpr, padding * dpr, padding * dpr);

  return { width, height };
}

function drawFragment(
  context: CanvasRenderingContext2D,
  fragment: ParticleFragment,
  progress: number,
  mode: ParticleEffectMode,
  dpr: number,
): void {
  const eased = easeOutQuad(progress);
  const maxAlpha = mode === ParticleEffectMode.Dissolve ? 1 : IDLE_MAX_ALPHA;

  context.globalAlpha = maxAlpha * (1 - progress);
  context.fillStyle = fragment.color;

  const x = snapToDevicePixel(fragment.x + fragment.displacementX * eased, dpr);
  const y = snapToDevicePixel(
    fragment.y +
      fragment.displacementY * eased +
      fragment.gravity * progress * progress,
    dpr,
  );
  const width = snapToDevicePixel(fragment.width, dpr);
  const height = snapToDevicePixel(fragment.height, dpr);

  context.fillRect(x, y, width, height);
}

function easeOutQuad(progress: number): number {
  return progress * (2 - progress);
}

function snapToDevicePixel(value: number, dpr: number): number {
  return Math.round(value * dpr) / dpr;
}
