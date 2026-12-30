// The open ground's rain-soaked paving as a spoken sentence, for the
// screen-reader describe key.
//
// Round 257 taught the describe key the cobbles under the lane roof are damp
// (GROUND_DAMP, from the covered wetness) and round 258 taught it the canopy's
// eave drips. The open ground -- the plaza the rain actually falls on -- still
// had no spoken line for its wet stone: the player hears "It is raining
// steadily." and the wet-step sound underfoot, but the key never says the
// paving is soaked. This module is the pure spoken rule for that open paving,
// so the sentence and the floor finish the eye sees come from the same number.
//
// Three decisions are worth the words.
//
// 1. The question is surfaceWetness(seconds) >= WETNESS_THRESHOLD -- the same
//    module and threshold the open plaza floor's finish (world.js wetFloorFinish
//    / floorFinishForWetness), the puddle field and the lamp streaks use.
//    Reading the number from wetness.js rather than re-deriving the rain
//    schedule means the spoken soaking and the visible gloss cannot disagree
//    if the threshold or the lookback moves.
//
// 2. Only the literal area string 'plaza' is open paving the key names this
//    way, checked as an own property (the same map and hasOwnProperty guard
//    groundannounce.js and eaveannounce.js keep), so a boxed String, a
//    prototype key, a number or a hostile object whose toString throws is
//    silent and never throws. A non-finite or throwing clock reads as dry.
//    The lane is covered by GROUND_DAMP; outside ground is not a paved area
//    and says nothing.
//
// 3. The sentence follows the weather and the damp-floor sentence in the
//    describe key, so on the plaza the key reads: the weather, the time, then
//    the soaked paving.
//
// Everything here is pure: no Three.js, no DOM, no clock reads, no Math.random.
// It imports only surfaceWetness and WETNESS_THRESHOLD from ./wetness.js
// (itself pure). Every export is total -- it never throws, never yields NaN.
import { surfaceWetness, WETNESS_THRESHOLD } from './wetness.js';
// Round 262: the lane's open ends are open-sky paving too, so the soaked
// sentence follows the player's spot there as well as the plaza.
import { laneOpen } from './laneends.js';

/** The sentence the describe key speaks for the soaked paving on the plaza. */
export const PAVING_SOAKED = 'The paving is soaked with rain.';

/** Areas whose open ground the describe key calls soaked. */
export const PAVING_SOAKED_AREAS = Object.freeze({ plaza: true });

/**
 * Whether the describe key should say the open paving is soaked at this clock
 * second and area. True only in the literal 'plaza' area with a finite clock
 * whose open-sky surface wetness is at or above WETNESS_THRESHOLD. A junk or
 * hostile area, or a non-finite clock, is false and never throws.
 */
export function pavingSoaked(seconds, area, point) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return false;
  let open = false;
  try {
    open = (typeof area === 'string' && Object.prototype.hasOwnProperty.call(PAVING_SOAKED_AREAS, area)) || laneOpen(area, point);
  } catch (e) {
    open = false;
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
 * The spoken sentence for the soaked plaza paving at this clock second, or ''
 * when the ground is dry, the player is not on the plaza or the input is junk.
 * Total: any throwing input reads as ''.
 */
export function pavingSentence(seconds, area, point) {
  try {
    return pavingSoaked(seconds, area, point) ? PAVING_SOAKED : '';
  } catch (e) {
    return '';
  }
}
