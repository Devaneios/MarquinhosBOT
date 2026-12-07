import {
  ACHIEVEMENT_RARITY_PALETTES,
  type AchievementRarity,
} from './rarityPalette';

export const ParticleEffectMode = {
  IdleSparks: 'idle-sparks',
  Dissolve: 'dissolve',
} as const;
export type ParticleEffectMode =
  (typeof ParticleEffectMode)[keyof typeof ParticleEffectMode];

export type ParticleEffectConfig =
  | { mode: typeof ParticleEffectMode.IdleSparks; rarity: AchievementRarity }
  | {
      mode: typeof ParticleEffectMode.Dissolve;
      rarity: AchievementRarity;
      durationMs: number;
    };

export interface Dimensions {
  width: number;
  height: number;
}

export interface ParticleFragment {
  x: number;
  y: number;
  width: number;
  height: number;
  releaseMs: number;
  lifetimeMs: number;
  displacementX: number;
  displacementY: number;
  gravity: number;
  color: string;
  cutoutPath: string;
}

export const IDLE_CYCLE_MS = 2400;

const DISSOLVE_PIXEL_SIZE = 4;
const IDLE_PIXEL_SIZE = 3;
const CORNER_CUT_DEPTH_PX = 4;
const CORNER_CUT_SPAN_PX = 8;
const HASH_PRIME_X = 73856093;
const HASH_PRIME_Y = 19349663;
const MAX_SPRAY_HALF_ANGLE_RAD = Math.PI / 3;
const DISSOLVE_WAVE_SPAN_RATIO = 0.48;
const RELEASE_QUANTUM_MS = 16;

interface CellGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
  distanceFromSide: number;
  distanceFromTopOrBottom: number;
}

export function createBannerFragments(
  bounds: Dimensions,
  config: ParticleEffectConfig,
): ParticleFragment[] {
  const isDissolve = config.mode === ParticleEffectMode.Dissolve;
  const pixelSize = isDissolve ? DISSOLVE_PIXEL_SIZE : IDLE_PIXEL_SIZE;
  const palette = ACHIEVEMENT_RARITY_PALETTES[config.rarity];
  const dissolveColors = [
    palette.highlight,
    palette.base,
    palette.shadow,
    palette.deep,
  ];

  const fragments: ParticleFragment[] = [];

  for (let y = 0; y < bounds.height; y += pixelSize) {
    for (let x = 0; x < bounds.width; x += pixelSize) {
      const cell = measureCell(x, y, pixelSize, bounds);
      if (isInsideCornerChamfer(cell)) continue;
      if (!isDissolve && !isOnWornNotchBand(cell, bounds)) continue;

      const { seed, noise } = hashCell(x, y);
      const travel = isDissolve ? 10 + (noise % 13) : 22 + (noise % 19);
      const { displacementX, displacementY } = computeSprayDisplacement(
        cell,
        bounds,
        seed,
        noise,
        travel,
      );

      const releaseMs =
        config.mode === ParticleEffectMode.Dissolve
          ? computeDissolveReleaseMs(cell, bounds, config.durationMs, noise)
          : (seed >>> 0) % IDLE_CYCLE_MS;

      fragments.push({
        x,
        y,
        width: isDissolve ? cell.width : pixelSize,
        height: isDissolve ? cell.height : pixelSize,
        releaseMs,
        lifetimeMs: isDissolve ? 470 + (noise % 16) * 4 : 1850 + (noise % 450),
        displacementX,
        displacementY,
        gravity: isDissolve ? 12 + (noise % 13) : 0,
        color: isDissolve
          ? (dissolveColors[noise % dissolveColors.length] ?? palette.base)
          : palette.highlight,
        cutoutPath: `M${x} ${y}h${cell.width}v${cell.height}h-${cell.width}Z`,
      });
    }
  }

  fragments.sort((a, b) => a.releaseMs - b.releaseMs);
  return fragments;
}

function measureCell(
  x: number,
  y: number,
  pixelSize: number,
  bounds: Dimensions,
): CellGeometry {
  const width = Math.min(pixelSize, bounds.width - x);
  const height = Math.min(pixelSize, bounds.height - y);
  return {
    x,
    y,
    width,
    height,
    distanceFromSide: Math.min(x, bounds.width - x - width),
    distanceFromTopOrBottom: Math.min(y, bounds.height - y - height),
  };
}

function isInsideCornerChamfer(cell: CellGeometry): boolean {
  const nearestEdge = Math.min(
    cell.distanceFromSide,
    cell.distanceFromTopOrBottom,
  );
  const secondEdge = Math.max(
    cell.distanceFromSide,
    cell.distanceFromTopOrBottom,
  );
  return nearestEdge < CORNER_CUT_DEPTH_PX && secondEdge < CORNER_CUT_SPAN_PX;
}

// Keep these source bands aligned with the worn notches in global.css.
function isOnWornNotchBand(cell: CellGeometry, bounds: Dimensions): boolean {
  const distRight = bounds.width - cell.x - cell.width;
  const distBottom = bounds.height - cell.y - cell.height;

  const onTopLeftNotch =
    (cell.y === 0 && cell.x >= 12 && cell.x < 36) ||
    (cell.x === 0 && cell.y >= 28 && cell.y < 52);
  const onBottomRightNotch =
    (distBottom <= 0 && distRight >= 12 && distRight < 36) ||
    (distRight <= 0 && distBottom >= 28 && distBottom < 52);

  return onTopLeftNotch || onBottomRightNotch;
}

function hashCell(x: number, y: number): { seed: number; noise: number } {
  const seed = ((x + 1) * HASH_PRIME_X) ^ ((y + 1) * HASH_PRIME_Y);
  return { seed, noise: (seed >>> 0) % 100 };
}

function computeSprayDisplacement(
  cell: CellGeometry,
  bounds: Dimensions,
  seed: number,
  noise: number,
  travel: number,
): { displacementX: number; displacementY: number } {
  const angleNoise = ((seed >>> 8) % 100) / 100;
  const angle = (angleNoise * 2 - 1) * MAX_SPRAY_HALF_ANGLE_RAD;
  const tangentSign = noise % 2 === 0 ? 1 : -1;
  const normalTravel = travel * Math.cos(angle);
  const tangentTravel = travel * Math.sin(angle) * tangentSign;

  if (cell.distanceFromSide < cell.distanceFromTopOrBottom) {
    const horizontalSign = cell.x >= bounds.width / 2 ? 1 : -1;
    return {
      displacementX: horizontalSign * normalTravel,
      displacementY: tangentTravel,
    };
  }

  const verticalSign = cell.y >= bounds.height / 2 ? 1 : -1;
  return {
    displacementX: tangentTravel,
    displacementY: verticalSign * normalTravel,
  };
}

function computeDissolveReleaseMs(
  cell: CellGeometry,
  bounds: Dimensions,
  exitDurationMs: number,
  noise: number,
): number {
  const diagonalProgress =
    (cell.x / bounds.width +
      cell.y / bounds.height +
      cell.width / bounds.width +
      cell.height / bounds.height) /
    2;
  const waveProgress = Math.min(diagonalProgress, 1 - diagonalProgress) * 2;
  const rawReleaseMs =
    waveProgress * exitDurationMs * DISSOLVE_WAVE_SPAN_RATIO + (noise % 12);
  // Quantize to frame-sized steps to reduce clip-path mutations.
  return Math.round(rawReleaseMs / RELEASE_QUANTUM_MS) * RELEASE_QUANTUM_MS;
}
