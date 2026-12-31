// The standing rainwater in the plaza's hollows as a spoken sentence, for the
// screen-reader describe key.
//
// Round 259 gave the describe key the soaked paving on the plaza, but the
// puddle field (src/puddles.js, mesh 'meadow-puddles') is a separate thing the
// eye sees: once the rain passes its threshold, glossy pools stand in the
// hollows across the paving, and the key never named the water a blind player
// would step through. This module is the pure spoken rule for that standing
// water, so the sentence and the visible field come from the same number.
//
// Three decisions are worth the words.
//
// 1. The question is surfaceWetness(seconds) >= WETNESS_THRESHOLD -- the same
//    wetness and threshold puddleRainActive (wetness.js) and the plaza floor
//    finish read, and the spelling pavingannounce.js already uses. Reading the
//    number from wetness.js rather than re-deriving the rain schedule means
//    the spoken water and the visible pools cannot disagree if the threshold
//    or the lookback moves.
//
// 2. The literal area string 'plaza' carries the puddles (all 18 default
//    puddles land inside the plaza square), and so does a 'lane' spot in one of
//    the lane's open ends where the round-265 lane puddles lie (laneOpen);
//    under the canopy, or without a position hint, the lane stays silent. The own
//    property check is the same map and hasOwnProperty guard groundannounce,
//    eaveannounce and pavingannounce keep, so a boxed String, a prototype key,
//    a number or a hostile object whose toString throws is silent and never
//    throws. A non-finite or throwing clock reads as dry.
//
// 3. The spoken rule ignores the quality tier. The visible field also drops on
//    the low tier (puddlesEnabled), because a translucent fill-rate hungry
//    sheet is the sort of thing the low tier loses; that is a rendering
//    budget, not a fact about the world. The announce family precedent
//    (weather, ground, eaves, paving) speaks the world, not the tier, so a
//    low-tier player is still told the puddles are there.
//
// The sentence follows the soaked paving in the describe key, so on the plaza
// the key reads: the time, the weather, the soaked paving, then the water in
// the hollows.
//
// Everything here is pure: no Three.js, no DOM, no clock reads, no Math.random.
// It imports only surfaceWetness and WETNESS_THRESHOLD from ./wetness.js
// (itself pure). Every export is total -- it never throws, never yields NaN.
import { surfaceWetness, WETNESS_THRESHOLD } from './wetness.js';
import { laneOpen } from './laneends.js';

/** The sentence the describe key speaks for the standing water on the plaza. */
export const PUDDLE_STANDING = 'Rainwater stands in the hollows of the paving.';

/** Areas whose paving the describe key says holds standing water. */
export const PUDDLE_STANDING_AREAS = Object.freeze({ plaza: true });

/**
 * Whether the describe key should say water stands in the hollows at this
 * clock second and area. True only in the literal 'plaza' area with a finite
 * clock whose open-sky surface wetness is at or above WETNESS_THRESHOLD. A
 * junk or hostile area, or a non-finite clock, is false and never throws.
 */
export function puddleStanding(seconds, area, point) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return false;
  let open = false;
  try {
    open = typeof area === 'string' && Object.prototype.hasOwnProperty.call(PUDDLE_STANDING_AREAS, area);
  } catch (e) {
    open = false;
  }
  // Round 265: the lane's open ends (gate approach, far dark end) hold puddles
  // too, never its roofed middle; laneOpen is the same positional rule the
  // paving sentence uses, and without a usable point it stays false.
  if (!open) {
    try {
      open = laneOpen(area, point);
    } catch (e) {
      open = false;
    }
  }
  if (!open) return false;
  let wetness = 0;
  try {
    wetness = surfaceWetness(seconds);
  } catch (e) {
    wetness = 0;
  }
  if (typeof wetness !== 'number' || !Number.isFinite(wetness)) return false;
  return wetness >= WETNESS_THRESHOLD;
}

/**
 * The spoken sentence for the standing water at this clock second, or '' when
 * the ground is dry, the player is not on the plaza or the input is junk.
 * Total: any throwing input reads as ''.
 */
export function puddleSentence(seconds, area, point) {
  try {
    return puddleStanding(seconds, area, point) ? PUDDLE_STANDING : '';
  } catch (e) {
    return '';
  }
}
