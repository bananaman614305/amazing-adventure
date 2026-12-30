// The sound of the canopy's eave drips: when a bead ticks, how loud and where
// in the stereo field, decided without a GPU or an AudioContext.
//
// Round 252 put the market lane's eave drips on screen -- beads that detach from
// the two gutter lines of the canopy whenever the shower runs. Round 247 gave
// the shower its rain bed, the lane its murmur and the fountain its water, but
// the drips themselves make no sound, so a wet canopy reads as a moving picture
// the ear never confirms. This module owns the one thing the audio graph needs
// to answer: which drip ticks in the next frame, at what pitch, at what gain and
// at what stereo pan.
//
// Four decisions are worth the words.
//
// 1. The ticks are sparse and quiet. A bead every frame from 96 drips would be a
//    buzz, not a drip. Twelve voices tick on their own seeded periods of 1.6-4.2
//    seconds, so a steady shower makes a handful of small plinks a second, each
//    under DRIP_SOUND_MAX_GAIN (0.06) -- well below the loudest cue. The cadence
//    rides the weather the same way the visible field does: dropsIntensity is
//    the intensity (and the wetness residue that keeps a drying canopy ticking),
//    and below the rain threshold nothing sounds at all.
//
// 2. The voices are the visible beads. A voice's (x, z) is taken from
//    dropsSpawns -- the same seeded field, keep-outs and all -- so the sound
//    comes from where a bead actually hangs, never from a separate guess at the
//    gutter that could drift away from the canopy.
//
// 3. Loudness is distance and the wall. Within DRIP_SOUND_FULL_DISTANCE the tick
//    is at full gain, then falls linearly to silence at DRIP_SOUND_MAX_HEAR_DISTANCE
//    (ten metres -- the lane is 8 m wide, so a drip on the far eave is barely
//    heard). Behind the plaza's north wall murmurOcclusion mutes the tick to
//    MURMUR_OCCLUDED_GAIN, because the same stone that muffles the lane's murmur
//    stands between the plaza and the drip. A tick is a point source, so its
//    stereo pan is stepPan's sine rule, the one the villagers' footsteps use.
//
// 4. The window is bounded. The frame loop reports the clock span it just
//    covered, and a clock jump (a forced setClock, a long pause) must not burst
//    a handful of stale ticks at once: a window longer than DRIP_SOUND_MAX_WINDOW
//    or not moving forward yields no events, and a single window is capped at
//    DRIP_SOUND_MAX_EVENTS oldest-first.
//
// Everything here is seeded (mulberry32, copied rather than imported so the
// module stands alone) and pure: no Three.js, no DOM, no clock reads, no
// Math.random. Two identical calls produce bit-identical numbers, and every
// export is total -- junk input degrades to silence or an empty list, never a
// throw and never NaN.

import { dropsSpawns, dropsDefaultKeepOuts, dropsIntensity, DROPS_MIN_INTENSITY } from './lanecanopydrops.js';
import { murmurOcclusion } from './occlusion.js';
import { stepPan } from './step-pan.js';

/** Seed for the voice table. Fixed so every run ticks the same voices. */
export const DRIP_SOUND_SEED = 0x51e7a3;

/** How many drip voices tick. Each has its own period and pitch. */
export const DRIP_SOUND_VOICES = 12;

/** Hard cap on the voice count a caller can ask for. */
export const DRIP_SOUND_MAX_VOICES = 32;

/** Shortest gap between two ticks of the same voice, in seconds. */
export const DRIP_SOUND_MIN_PERIOD = 1.6;

/** Longest gap between two ticks of the same voice, in seconds. */
export const DRIP_SOUND_MAX_PERIOD = 4.2;

/** Lowest pitch of a tick in Hz. */
export const DRIP_SOUND_MIN_HZ = 900;

/** Highest pitch of a tick in Hz. */
export const DRIP_SOUND_MAX_HZ = 1700;

/** Loudest a single tick may be at the listener's own feet. */
export const DRIP_SOUND_MAX_GAIN = 0.06;

/** Metres inside which a tick keeps its full gain. */
export const DRIP_SOUND_FULL_DISTANCE = 1.2;

/** Metres at or beyond which a tick is too far to hear at all. */
export const DRIP_SOUND_MAX_HEAR_DISTANCE = 10;

/** Longest clock window one call may report, in seconds. */
export const DRIP_SOUND_MAX_WINDOW = 0.5;

/** Most ticks a single window may return. */
export const DRIP_SOUND_MAX_EVENTS = 3;

/** How strongly a tick carries by phase, as a gain multiplier. A low dusk sky
 *  makes the lane quiet and the ticks stand out; midday masks them; at night
 *  the ear is close and the ticks carry a little better than by day. Any
 *  unknown phase id falls back to the day value. */
export const DRIP_SOUND_PHASE_GAIN = Object.freeze({ day: 0.6, dusk: 1, night: 0.75 });

/** A small deterministic PRNG (mulberry32). Copied from the other pure modules
 *  rather than imported, so this module stands alone. */
function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t = (t + 0x6D2B79F5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function clampNumber(value, lo, hi, fallback = lo) {
  if (!finiteNumber(value)) return fallback;
  return Math.min(hi, Math.max(lo, value));
}

/** Reads one option through a guard so a hostile options object cannot throw. */
function readOption(options, key, fallback) {
  try {
    if (!options || typeof options !== 'object') return fallback;
    const value = options[key];
    return value === undefined ? fallback : value;
  } catch (e) {
    return fallback;
  }
}

/** A plain coordinate pair; arrays and null are not. */
function isPoint(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * The table of drip voices, each `{ x, z, period, phase, pitch }`.
 *
 * Positions come from the visible drip field (dropsSpawns with the same
 * keep-outs the world uses), taking every stride-th spawn so the voices spread
 * across both eave lines and the whole covered span. `period`, `phase` and
 * `pitch` are seeded: a period in [DRIP_SOUND_MIN_PERIOD, DRIP_SOUND_MAX_PERIOD],
 * a phase in [0, period), and a pitch in [DRIP_SOUND_MIN_HZ, DRIP_SOUND_MAX_HZ].
 *
 * `options` may carry `count` (clamped to 0..DRIP_SOUND_MAX_VOICES, floored;
 * a non-finite count reads as DRIP_SOUND_VOICES) and `seed` (a non-finite seed
 * reads as DRIP_SOUND_SEED). Total: never throws, every number is finite, and
 * identical inputs yield bit-identical voices.
 */
export function eaveDripVoices(options = {}) {
  const rawCount = readOption(options, 'count', DRIP_SOUND_VOICES);
  const n = finiteNumber(rawCount)
    ? Math.min(DRIP_SOUND_MAX_VOICES, Math.max(0, Math.floor(rawCount)))
    : DRIP_SOUND_VOICES;
  const rawSeed = readOption(options, 'seed', DRIP_SOUND_SEED);
  const seed = finiteNumber(rawSeed) ? rawSeed : DRIP_SOUND_SEED;
  if (n <= 0) return [];

  let spawns = [];
  try {
    spawns = dropsSpawns({ keepOuts: dropsDefaultKeepOuts() });
  } catch (e) {
    spawns = [];
  }
  if (!Array.isArray(spawns) || spawns.length === 0) return [];

  const rng = mulberry32(seed >>> 0);
  // A stride that is not a divisor of the spawn count keeps the sample from
  // landing on one eave line only: dropsSpawns alternates lines by index, and an
  // even stride (96 spawns / 12 voices = 8) would pick every bead on the west
  // side. One step off an even stride alternates the parity again.
  let stride = Math.max(1, Math.floor(spawns.length / n));
  if (stride > 1 && stride % 2 === 0) stride += 1;
  const voices = [];
  for (let i = 0; i < n; i += 1) {
    const spawn = spawns[(i * stride) % spawns.length];
    if (!spawn || !finiteNumber(spawn.x) || !finiteNumber(spawn.z)) continue;
    const period = DRIP_SOUND_MIN_PERIOD + rng() * (DRIP_SOUND_MAX_PERIOD - DRIP_SOUND_MIN_PERIOD);
    const phase = rng() * period;
    const pitch = DRIP_SOUND_MIN_HZ + rng() * (DRIP_SOUND_MAX_HZ - DRIP_SOUND_MIN_HZ);
    voices.push(Object.freeze({ x: spawn.x, z: spawn.z, period, phase, pitch }));
  }
  return voices;
}

/** The phase multiplier for a tick, with an unknown or junk phase reading as day. */
export function eaveDripPhaseGain(phase) {
  if (typeof phase !== 'string' || !Object.prototype.hasOwnProperty.call(DRIP_SOUND_PHASE_GAIN, phase)) {
    return DRIP_SOUND_PHASE_GAIN.day;
  }
  return DRIP_SOUND_PHASE_GAIN[phase];
}

/**
 * The gain of one drip voice for a listener, in [0, DRIP_SOUND_MAX_GAIN].
 *
 * `options`: `{ seconds, muted, volume, phase }`. The intensity is the drip
 * field's own (dropsIntensity at the clock second), so a dry clock or a wetness
 * residue below the rain threshold gives 0. Distance falls linearly from
 * DRIP_SOUND_FULL_DISTANCE to DRIP_SOUND_MAX_HEAR_DISTANCE, the wall's
 * occlusion (murmurOcclusion at the listener) mutes what stands behind it, the
 * phase scales it, and a clamped volume multiplies it. Junk in any slot reads
 * as silence: never throws, never NaN.
 */
export function eaveDripGain(voice, listener, options = {}) {
  if (!isPoint(voice) || !isPoint(listener)) return 0;
  if (readOption(options, 'muted', false) === true) return 0;
  const vx = finiteNumber(voice.x) ? voice.x : NaN;
  const vz = finiteNumber(voice.z) ? voice.z : NaN;
  const lx = finiteNumber(listener.x) ? listener.x : NaN;
  const lz = finiteNumber(listener.z) ? listener.z : NaN;
  if (!Number.isFinite(vx) || !Number.isFinite(vz) || !Number.isFinite(lx) || !Number.isFinite(lz)) return 0;

  const seconds = readOption(options, 'seconds', 0);
  let intensity = 0;
  try {
    intensity = dropsIntensity(seconds);
  } catch (e) {
    intensity = 0;
  }
  if (!finiteNumber(intensity) || intensity < DROPS_MIN_INTENSITY) return 0;

  const volumeRaw = readOption(options, 'volume', 1);
  const volume = finiteNumber(volumeRaw) ? Math.max(0, Math.min(1, volumeRaw)) : 0;
  if (volume <= 0) return 0;

  const distance = Math.hypot(vx - lx, vz - lz);
  if (!Number.isFinite(distance) || distance >= DRIP_SOUND_MAX_HEAR_DISTANCE) return 0;
  const distanceGain = distance <= DRIP_SOUND_FULL_DISTANCE
    ? 1
    : (DRIP_SOUND_MAX_HEAR_DISTANCE - distance) / (DRIP_SOUND_MAX_HEAR_DISTANCE - DRIP_SOUND_FULL_DISTANCE);

  let occluded = 1;
  try {
    occluded = murmurOcclusion(lx, lz);
  } catch (e) {
    occluded = 1;
  }
  if (!finiteNumber(occluded)) occluded = 1;

  const phaseGain = eaveDripPhaseGain(readOption(options, 'phase', 'day'));
  const gain = Math.min(1, intensity) * distanceGain * occluded * phaseGain * volume * DRIP_SOUND_MAX_GAIN;
  if (!Number.isFinite(gain) || gain <= 0) return 0;
  return Math.min(DRIP_SOUND_MAX_GAIN, gain);
}

/**
 * The stereo pan of one voice for a listener at `listener` facing `yaw`, from
 * step-pan.js's sine rule (negative left, positive right). Finite and inside
 * [-1, 1] for every input; junk reads as centred.
 */
export function eaveDripPan(voice, listener, yaw) {
  try {
    return stepPan(listener, voice, yaw).pan;
  } catch (e) {
    return 0;
  }
}

/**
 * The ticks due in the clock window `(from, to]`, oldest first.
 *
 * `options`: `{ from, to, voices, listener, yaw, seconds, muted, volume, phase }`.
 * A voice with phase p and period P ticks at p + k*P for integer k; the tick
 * reported is the first strictly after `from` and not after `to`, each with its
 * gain (eaveDripGain) and pan (eaveDripPan). `seconds` is the clock second the
 * intensity is read at and defaults to `to`. `voices` defaults to
 * `eaveDripVoices()`. Ticks whose gain is 0 are dropped, and at most
 * DRIP_SOUND_MAX_EVENTS events are returned, the earliest first.
 *
 * A non-finite or reversed window, a window longer than DRIP_SOUND_MAX_WINDOW
 * (a clock jump or a pause), or a junk voice table yields `[]`: a long jump
 * must not burst a handful of stale ticks at once. Each event is frozen
 * `{ at, x, z, gain, pan, pitch, voice }`. Total: never throws, never NaN.
 */
export function eaveDripEvents(options = {}) {
  const from = readOption(options, 'from', NaN);
  const to = readOption(options, 'to', NaN);
  if (!finiteNumber(from) || !finiteNumber(to)) return [];
  const span = to - from;
  if (!(span > 0) || span > DRIP_SOUND_MAX_WINDOW) return [];

  const listener = readOption(options, 'listener', null);
  let voices = readOption(options, 'voices', null);
  if (!Array.isArray(voices)) {
    try { voices = eaveDripVoices(); } catch (e) { voices = []; }
  }

  const secondsRaw = readOption(options, 'seconds', to);
  const seconds = finiteNumber(secondsRaw) ? secondsRaw : to;
  const yaw = readOption(options, 'yaw', 0);
  const gainOpts = {
    seconds,
    muted: readOption(options, 'muted', false),
    volume: readOption(options, 'volume', 1),
    phase: readOption(options, 'phase', 'day')
  };

  const events = [];
  for (let i = 0; i < voices.length; i += 1) {
    const voice = voices[i];
    if (!isPoint(voice)) continue;
    const period = voice.period;
    const phase = voice.phase;
    if (!finiteNumber(period) || period <= 0 || !finiteNumber(phase)) continue;
    // The first tick strictly after `from`: k = floor((from - phase)/period) + 1.
    const k = Math.floor((from - phase) / period) + 1;
    const at = phase + k * period;
    if (!(at > from) || at > to) continue;
    const gain = eaveDripGain(voice, listener, gainOpts);
    if (!(gain > 0)) continue;
    const pan = eaveDripPan(voice, listener, yaw);
    const pitch = finiteNumber(voice.pitch)
      ? Math.min(DRIP_SOUND_MAX_HZ, Math.max(DRIP_SOUND_MIN_HZ, voice.pitch))
      : DRIP_SOUND_MIN_HZ;
    events.push(Object.freeze({ at, x: voice.x, z: voice.z, gain, pan, pitch, voice: i }));
  }
  events.sort((a, b) => a.at - b.at || a.voice - b.voice);
  return events.slice(0, DRIP_SOUND_MAX_EVENTS);
}
