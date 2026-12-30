// The sound of the shower: how loud the rain bed is at this clock second and
// this spot, decided without an AudioContext.
//
// The world has drawn the weather for many rounds -- falling streaks, splash
// rings, puddles that fill and dry, wet stone that reflects the lamps -- but
// the soundscape only ever had the day-phase drone, the lane's market murmur
// and the fountain's water. A shower you can see and not hear reads as a
// picture of rain rather than as weather. This module owns the one number the
// audio graph needs: the bed gain, which rides the same `rainIntensityAt` pulse
// the streaks and splashes ride, so the sound swells and falls exactly when
// the visible rain does rather than being a constant hiss.
//
// Three decisions are worth the words.
//
// 1. The rain is a bed, not a cue. It sits under the drone's loudest phase and
//    under the cues, at RAIN_BED_MAX_GAIN (0.04), because it plays for as long
//    as the pulse is up: a steady noise floor has to be quiet to stay
//    pleasant, where a one-shot cue can afford its peak. The cap also keeps it
//    below the ambience ceiling audio.js enforces (MAX_AMBIENCE_GAIN 0.08).
//
// 2. The lane is covered. The market lane is a roofed corridor of stalls, so
//    a shower heard from inside it is muffled and distant: `rainCoverFactor`
//    scales the open-ground gain by RAIN_BED_COVERED_FACTOR. It deliberately
//    depends only on the area name, not on a position: the lane bed already
//    fades by distance from the lane, and stacking two distance rules for one
//    roof would double-count the opening.
//
// 3. Silence is the default on junk. A non-finite clock second means "we do
//    not know when it is", so the bed is silent rather than stuck at whatever
//    the last guest value was; a non-finite volume reads as zero because
//    audio.js's own clampGain treats a broken gain as silence rather than as
//    full volume. `muted` counts only when literally true, so a truthy junk
//    value cannot mute the world by accident.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// Every export is total -- a hostile options object (throwing getters, null,
// a number) degrades to the defaults and nothing ever returns NaN.

import { rainIntensityAt } from './weather.js';
// Round 263: the lane's open ends are open sky, so the muffled factor follows
// the player's spot there. The box is derived from the same constants
// raincover.js uses (the ceiling span and the eave overhang) -- imported here
// rather than from raincover.js, which itself imports this module's factor.
import { LANE } from './areas.js';
import { LANE_EAVE_OVERHANG, laneCeilingSpan } from './laneceiling.js';

/** Loudest the rain bed may get, at the pulse's peak in the open plaza. */
export const RAIN_BED_MAX_GAIN = 0.04;

/** The lane's roofed corridor hears the shower at this fraction of open ground. */
export const RAIN_BED_COVERED_FACTOR = 0.35;

/** Gains below this are treated as silence (the pulse's zero-crossing crumbs). */
const RAIN_BED_SILENCE_FLOOR = 1e-6;

/** The area names the rain respects. Anything else is open ground. */
const COVERED_AREAS = Object.freeze({ lane: RAIN_BED_COVERED_FACTOR });

/**
 * Whether a point lies under the canopy box (closed, the same box
 * raincover.js rainCoverBox builds): lane span plus eave overhang across,
 * the ceiling span along. Junk reads as covered, keeping the area rule.
 */
function underCanopy(x, z) {
  if (typeof x !== 'number' || !Number.isFinite(x) || typeof z !== 'number' || !Number.isFinite(z)) return true;
  const overhang = Number.isFinite(LANE_EAVE_OVERHANG) ? Math.abs(LANE_EAVE_OVERHANG) : 0;
  const span = laneCeilingSpan();
  return x >= LANE.minX - overhang && x <= LANE.maxX + overhang && z >= span.minZ && z <= span.maxZ;
}

/**
 * How much of the open-sky shower this area (and spot) hears: 1 on open
 * ground or at the lane's open ends, the covered factor under the canopy.
 * Without a point the area rule applies; a junk point keeps the area rule.
 * Total: a junk area name is open ground.
 */
export function rainCoverFactor(area, point) {
  if (typeof area === 'string' && Object.prototype.hasOwnProperty.call(COVERED_AREAS, area)) {
    let p = null;
    try {
      p = point && typeof point === 'object' ? point : null;
      if (p && !underCanopy(p.x, p.z)) return 1;
    } catch (e) {
      p = null;
    }
    return COVERED_AREAS[area];
  }
  return 1;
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

/**
 * The rain bed gain for a clock second and listener, in [0, RAIN_BED_MAX_GAIN].
 * `options`: `{ muted, volume, area }`. Total: junk reads as silence for the
 * clock and the volume, and as the open plaza for the area.
 */
export function rainBedGain(seconds, options = {}) {
  const muted = readOption(options, 'muted', false) === true;
  if (muted) return 0;
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return 0;
  const volumeRaw = readOption(options, 'volume', 1);
  const volume = typeof volumeRaw === 'number' && Number.isFinite(volumeRaw)
    ? Math.max(0, Math.min(1, volumeRaw))
    : 0;
  if (volume <= 0) return 0;
  const area = readOption(options, 'area', 'plaza');
  const point = readOption(options, 'point', null);
  const intensity = rainIntensityAt(seconds);
  if (typeof intensity !== 'number' || !Number.isFinite(intensity) || intensity <= 0) return 0;
  const gain = intensity * RAIN_BED_MAX_GAIN * volume * rainCoverFactor(area, point);
  // sin(π) is not exactly zero in floating point, so the pulse's zero crossings
  // leave a crumb of around 1e-32 instead of a clean 0. A gain that far below
  // hearing is silence, and flooring it here keeps rainBedAudible() and the
  // audible dry spell honest rather than calling 1e-33 "raining".
  if (!Number.isFinite(gain) || gain < RAIN_BED_SILENCE_FLOOR) return 0;
  return Math.min(RAIN_BED_MAX_GAIN, gain);
}

/**
 * Whether the rain bed is audible at all this second, for callers that only
 * need to know if there is anything to fade to. Same inputs as rainBedGain.
 */
export function rainBedAudible(seconds, options = {}) {
  return rainBedGain(seconds, options) > 0;
}
