// Pure crowd-murmur math: how loud the market lane crowd bed should be from
// where the player stands.
//
// The lane already has a filtered-noise bed when the player is inside it. This
// module extends that idea to distance: the murmur is full inside the lane,
// fades linearly as the player walks away, and is silent beyond MURMUR_MAX_HEAR_DISTANCE.
// Same shape as NPC footstep attenuation (npcStepGainScale), so a single mental
// model covers both "a sound source gets quieter with distance" cases.
//
// No Three.js, no DOM, no AudioContext. All exports are total: non-finite inputs
// return a safe value, never throw, never produce NaN.

/** Distance outside the lane rectangle at which the murmur is at full gain. 0 means
 *  full gain only while inside (or on the boundary) of the lane. */
export const MURMUR_FULL_DISTANCE = 0;

/** Distance outside the lane rectangle beyond which the murmur is silent. */
export const MURMUR_MAX_HEAR_DISTANCE = 10;

// The lane bed should never be louder than the ambience ceiling used by audio.js.
// We keep the cap here as a plain number so this module has no audio.js import;
// audio.js passes its own ceiling when it wants strict clamping.
export const MURMUR_MAX_GAIN = 0.03;

// Default lane rectangle (matches LANE in areas.js). Kept as a plain object so
// callers can pass the real LANE; tests can pass small rectangles.
export const DEFAULT_LANE_RECT = Object.freeze({ minX: 6, maxX: 14, minZ: -26, maxZ: -17.5 });

// How the crowd bed scales with the day cycle: full by day, quieter at dusk,
// much quieter at night. Multiplied into the murmur gain before the ceiling
// clamp, so it can only attenuate, never push the bed above MURMUR_MAX_GAIN.
// Frozen so a bad caller cannot mutate the shared table.
export const MURMUR_PHASE_GAIN = Object.freeze({ day: 1, dusk: 0.7, night: 0.35 });

/**
 * Total phase scalar for the crowd bed. Accepts the phase id strings used by
 * daynight.js ('day'/'dusk'/'night'); any other value (null, undefined, NaN,
 * numbers, arrays, objects, unknown strings, empty string) returns 1, i.e.
 * behaves like day. Never throws, never returns NaN/Infinity.
 */
export function murmurPhaseGain(phase) {
  if (typeof phase !== 'string') return 1;
  if (!Object.hasOwn(MURMUR_PHASE_GAIN, phase)) return 1;
  const n = MURMUR_PHASE_GAIN[phase];
  return Number.isFinite(n) ? n : 1;
}

function finiteOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Euclidean distance from point (x, z) to an axis-aligned rectangle. Returns 0
 * when the point is inside or on the boundary. A malformed rect returns 0 (treat
 * as "at source") so a bad value never silences the bed unexpectedly.
 */
export function distanceToRect(x, z, rect = DEFAULT_LANE_RECT) {
  const px = finiteOr(x, 0);
  const pz = finiteOr(z, 0);
  if (!rect || typeof rect !== 'object') return 0;
  const minX = finiteOr(rect.minX, -Infinity);
  const maxX = finiteOr(rect.maxX, Infinity);
  const minZ = finiteOr(rect.minZ, -Infinity);
  const maxZ = finiteOr(rect.maxZ, Infinity);
  const dx = px < minX ? minX - px : px > maxX ? px - maxX : 0;
  const dz = pz < minZ ? minZ - pz : pz > maxZ ? pz - maxZ : 0;
  return Math.hypot(dx, dz);
}

/**
 * Linear falloff: distance <= MURMUR_FULL_DISTANCE => 1, >= MURMUR_MAX_HEAR_DISTANCE => 0.
 * Non-finite/negative distance => 1 (treat as at source). Total.
 */
export function murmurGainScale(distance) {
  const d = Number(distance);
  if (!Number.isFinite(d) || d <= MURMUR_FULL_DISTANCE) return 1;
  if (d >= MURMUR_MAX_HEAR_DISTANCE) return 0;
  const span = MURMUR_MAX_HEAR_DISTANCE - MURMUR_FULL_DISTANCE;
  return span > 0 ? 1 - (d - MURMUR_FULL_DISTANCE) / span : 0;
}

/**
 * The crowd murmur bed gain for a listener at (x, z).
 *
 * @param {number} x - listener world x
 * @param {number} z - listener world z
 * @param {object} [opts]
 * @param {boolean} [opts.muted=false] - true silences
 * @param {number} [opts.volume=1] - master volume scale 0..1 (clamped)
 * @param {object} [opts.lane=DEFAULT_LANE_RECT] - lane rectangle
 * @param {number} [opts.maxGain=MURMUR_MAX_GAIN] - upper clamp
 * @param {string} [opts.phase='day'] - day cycle phase id ('day'/'dusk'/'night')
 * @returns {number} gain in [0, maxGain]
 */
export function crowdMurmurGain(x, z, opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const { muted = false, volume = 1, lane = DEFAULT_LANE_RECT, maxGain = MURMUR_MAX_GAIN, phase = 'day' } = o;
  if (muted) return 0;
  const vol = Number(volume);
  const v = Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : 0;
  if (v <= 0) return 0;
  const cap = Number(maxGain);
  const ceiling = Number.isFinite(cap) && cap >= 0 ? cap : MURMUR_MAX_GAIN;
  const dist = distanceToRect(x, z, lane);
  const scale = murmurGainScale(dist);
  const phaseGain = murmurPhaseGain(phase);
  const raw = MURMUR_MAX_GAIN * v * scale * phaseGain;
  return Math.max(0, Math.min(ceiling, raw));
}