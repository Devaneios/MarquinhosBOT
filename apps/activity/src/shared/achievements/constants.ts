export const DESKTOP_MEDIA_QUERY = '(min-width: 640px)';
export const DESKTOP_SLOT_LIMIT = 3;
export const MOBILE_SLOT_LIMIT = 2;

export const BannerPhase = {
  Visible: 'visible',
  Leaving: 'leaving',
} as const;

export const BannerPlayback = {
  Playing: 'playing',
  Paused: 'paused',
} as const;

export const BANNER_EXIT_MS = 1100;

export const BANNER_DISPLAY_MS = 4500;
export const BANNER_STAGGER_MS = BANNER_EXIT_MS + 40;

export const ParticleEffectMode = {
  IdleSparks: 'idle-sparks',
  Dissolve: 'dissolve',
} as const;

export const IDLE_CYCLE_MS = 2400;

export const DISSOLVE_PIXEL_SIZE = 4;
export const IDLE_PIXEL_SIZE = 3;
export const CORNER_CUT_DEPTH_PX = 4;
export const CORNER_CUT_SPAN_PX = 8;
export const HASH_PRIME_X = 73856093;
export const HASH_PRIME_Y = 19349663;
export const MAX_SPRAY_HALF_ANGLE_RAD = Math.PI / 3;
export const DISSOLVE_WAVE_SPAN_RATIO = 0.48;
export const RELEASE_QUANTUM_MS = 16;

export const DISSOLVE_CANVAS_PADDING_PX = 88;
export const IDLE_CANVAS_PADDING_PX = 64;
export const IDLE_MAX_ALPHA = 0.85;
