// Pure fountain-water ambience maths: how loud the plaza fountain's water bed
// should be from where the player stands.
//
// The fountain sits at the centre of the plaza and is the one sound source that
// is always there, so it deserves the same treatment as the market lane crowd
// bed: full when the player is close, fading linearly as they walk away, silent
// beyond a hear distance, and scaled by the time of day so it does not shout
// over the night scene. The shape mirrors crowd-murmur.js so a single mental
// model covers both positional beds.
//
// No Three.js, no DOM, no AudioContext, no Math.random, no clock reads. All
// exports are total: non-finite input returns a safe value, never throws, never
// produces NaN.

/** Where the fountain's water sound originates. */
export const FOUNTAIN_X = 0;
export const FOUNTAIN_Z = 0;

/** Distance from the fountain at which the water is at full gain. */
export const FOUNTAIN_FULL_DISTANCE = 2;

/** Distance from the fountain beyond which the water is silent. */
export const FOUNTAIN_MAX_HEAR_DISTANCE = 14;

// The fountain bed should stay quieter than the lane crowd bed and well under
// the ambience ceiling, so the two beds never pile up into a wash.
export const FOUNTAIN_MAX_GAIN = 0.025;

// How the fountain water scales with the day cycle: full by day, a touch
// quieter at dusk, noticeably quieter at night so the plaza does not hum through
// the dark hours. Frozen so a bad caller cannot mutate the shared table.
export const FOUNTAIN_PHASE_GAIN = Object.freeze({ day: 1, dusk: 0.85, night: 0.7 });

/**
 * Total phase scalar for the fountain bed. Accepts the phase id strings used by
 * daynight.js ('day'/'dusk'/'night'); any other value returns 1. Never throws,
 * never returns NaN/Infinity.
 */
export function fountainWaterPhaseGain(phase) {
  if (typeof phase !== 'string') return 1;
  if (!Object.hasOwn(FOUNTAIN_PHASE_GAIN, phase)) return 1;
  const n = FOUNTAIN_PHASE_GAIN[phase];
  return Number.isFinite(n) ? n : 1;
}

function finiteOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Distance from the listener to the fountain origin. Always finite and >= 0.
 */
export function fountainDistance(x, z) {
  const px = finiteOr(x, 0);
  const pz = finiteOr(z, 0);
  return Math.hypot(px - FOUNTAIN_X, pz - FOUNTAIN_Z);
}

/**
 * Gain scale for a distance from the fountain: 1 inside FOUNTAIN_FULL_DISTANCE,
 * 0 beyond FOUNTAIN_MAX_HEAR_DISTANCE, linear in between.
 */
export function fountainWaterGainScale(distance) {
  const d = finiteOr(distance, FOUNTAIN_MAX_HEAR_DISTANCE + 1);
  if (d <= FOUNTAIN_FULL_DISTANCE) return 1;
  if (d >= FOUNTAIN_MAX_HEAR_DISTANCE) return 0;
  const span = FOUNTAIN_MAX_HEAR_DISTANCE - FOUNTAIN_FULL_DISTANCE;
  if (span <= 0) return 0;
  return 1 - (d - FOUNTAIN_FULL_DISTANCE) / span;
}

/**
 * The fountain water bed gain for a listener at (x, z). Total: non-finite
 * coordinates, null/undefined listener, or junk options all resolve to a safe
 * finite number. Muted returns 0. Volume is clamped to [0, 1]. The result is
 * clamped to maxGain (default FOUNTAIN_MAX_GAIN) or the caller's ceiling.
 */
export function fountainWaterGain(x, z, opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const muted = Boolean(o.muted);
  if (muted) return 0;
  const volume = Math.min(1, Math.max(0, finiteOr(o.volume, 1)));
  const maxGain = Number.isFinite(Number(o.maxGain)) ? Number(o.maxGain) : FOUNTAIN_MAX_GAIN;
  const phase = o.phase;
  const scale = fountainWaterGainScale(fountainDistance(x, z));
  const gain = scale * volume * fountainWaterPhaseGain(phase) * FOUNTAIN_MAX_GAIN;
  const clamped = Math.min(Math.max(gain, 0), maxGain);
  return Number.isFinite(clamped) ? clamped : 0;
}
