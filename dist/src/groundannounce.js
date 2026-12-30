// The lane's roofed floor as a spoken sentence, for the screen-reader describe key.
//
// Round 256 gave the covered lane floor its own damp finish: the lane floor now
// reads floorFinishForWetness(coveredFloorWetness(seconds)) (src/raincover.js),
// so under the canopy the cobbles stay damp rather than soaked. Round 254 taught
// the describe key that the rain is on the roof, so a blind player under the
// canopy hears "It is raining steadily on the roof." -- but the describe key
// still never said anything about the ground underfoot. The one player who
// cannot see the damp stone is told about the roof and not the floor it shelters.
// This module is the pure spoken rule for that roofed floor, so the sentence
// and the visible finish are derived from the same covered wetness.
//
// Two decisions are worth the words.
//
// 1. The threshold is WETNESS_THRESHOLD, the same one the puddles use, read from
//    wetness.js rather than copied. The spoken rule asks the exact question the
//    finish's tint and roughness ask -- is the covered floor above the damp
//    line? -- so the sentence and the visible wetness cannot disagree if the
//    threshold moves.
//
// 2. Only the literal area string 'lane' is covered, checked as an own property
//    (the same map and hasOwnProperty guard hudweather.js and weatherannounce.js
//    keep), so a boxed String, a prototype key, a number or a hostile object
//    whose toString throws is open ground and never throws. The clock goes
//    through coveredFloorWetness(), which already reads a non-finite second as
//    dry; a throwing or junk value is caught here as well so nothing leaks.
//
// Everything here is pure: no Three.js, no DOM, no clock reads, no Math.random.
// It imports only from ./raincover.js and ./wetness.js (both pure), and every
// export is total -- it never throws and never yields NaN or undefined.
import { coveredFloorWetness } from './raincover.js';
import { WETNESS_THRESHOLD } from './wetness.js';
// Round 262: the damp sentence is for the spot under the canopy; the lane's
// open ends are soaked like any open paving.
import { laneCovered } from './laneends.js';

/** The sentence the describe key speaks for the damp floor under the lane roof. */
export const GROUND_DAMP = 'The cobbles are damp under the roof.';

/** Areas whose ground underfoot the describe key calls damp under the roof. */
export const GROUND_DAMP_AREAS = Object.freeze({ lane: true });

/**
 * Whether the describe key should say the ground is damp at this clock second
 * and area. True only in the literal 'lane' area with a finite clock whose
 * covered floor wetness is at or above the puddle threshold. A junk or hostile
 * area, or a non-finite clock, is false and never throws.
 */
export function groundDamp(seconds, area, point) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return false;
  let covered = false;
  try {
    covered = laneCovered(area, point);
  } catch (e) {
    covered = false;
  }
  if (!covered) return false;
  let wetness = 0;
  try {
    wetness = coveredFloorWetness(seconds);
  } catch (e) {
    wetness = 0;
  }
  if (typeof wetness !== 'number' || !Number.isFinite(wetness)) return false;
  return wetness >= WETNESS_THRESHOLD;
}

/**
 * The spoken sentence for the covered lane floor at this clock second, or ''
 * when the floor is dry, the player is on open ground or the input is junk.
 * Total: any throwing input reads as ''.
 */
export function groundSentence(seconds, area, point) {
  try {
    return groundDamp(seconds, area, point) ? GROUND_DAMP : '';
  } catch (e) {
    return '';
  }
}
