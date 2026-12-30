// The lane canopy's eave drips as a spoken sentence, for the screen-reader
// describe key.
//
// Round 251 gave the market lane a roof, round 252 hung beads from its eave
// lines, round 253 gave those ticks a sound, and round 254 taught the describe
// key that in the lane the rain is on the roof. A blind player standing under
// the canopy during a shower therefore hears "It is raining steadily on the
// roof." -- but never that the roof's eaves are running. The one honest duty
// of a roof in a shower, the drips off its lip, is visible and audible and
// still unspoken.
//
// This module is the pure spoken rule for the eave drips, so the sentence and
// the visible/audible drip field ride the same intensity source.
//
// Three decisions are worth the words.
//
// 1. The question is dropsIntensity(seconds) >= DROPS_MIN_INTENSITY -- the exact
//    test dropsEnabled() applies before it draws a single bead (the sound rule
//    eaveDripGain() uses too). That keeps the sentence and the visible field in
//    lock-step: when the shower passes and the residue drops below the drip
//    threshold, the field stops and the sentence stops with it; while a faint
//    residue still ticks a bead, the sentence still speaks. Reading the
//    intensity from lanecanopydrops.js rather than re-deriving the schedule
//    means the two can never disagree if the threshold moves.
//
// 2. Only the literal area string 'lane' is under the canopy eave, checked as
//    an own property (the same map and hasOwnProperty guard groundannounce.js
//    and weatherannounce.js keep), so a boxed String, a prototype key, a
//    number or a hostile object whose toString throws is open ground and never
//    throws. A non-finite or throwing clock reads as no drip.
//
// 3. The sentence is pushed after the weather and the damp floor sentence, so
//    the describe key reads roof, floor, eave in the order the player meets
//    them: the rain on the roof, the cobbles underfoot, the water leaving the
//    eaves above both.
//
// Everything here is pure: no Three.js, no DOM, no clock reads, no Math.random.
// It imports only the drip intensity and threshold from ./lanecanopydrops.js
// (itself pure). Every export is total -- it never throws, never yields NaN.
import { dropsIntensity, DROPS_MIN_INTENSITY } from './lanecanopydrops.js';
// Round 262: the eaves are over the covered stretch; at the lane's open ends
// the player stands out from under them.
import { laneCovered } from './laneends.js';

/** The sentence the describe key speaks for the eave drips in the lane. */
export const EAVE_DRIP = 'Water drips from the eaves of the roof.';

/** Areas whose canopy eaves the describe key says are dripping. */
export const EAVE_DRIP_AREAS = Object.freeze({ lane: true });

/**
 * Whether the describe key should say the eave is dripping at this clock second
 * and area. True only in the literal 'lane' area with a finite clock whose drip
 * intensity is at or above DROPS_MIN_INTENSITY. A junk or hostile area, or a
 * non-finite clock, is false and never throws.
 */
export function eaveDrips(seconds, area, point) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return false;
  let covered = false;
  try {
    covered = laneCovered(area, point);
  } catch (e) {
    covered = false;
  }
  if (!covered) return false;
  let intensity = 0;
  try {
    intensity = dropsIntensity(seconds);
  } catch (e) {
    intensity = 0;
  }
  if (typeof intensity !== 'number' || !Number.isFinite(intensity)) return false;
  return intensity >= DROPS_MIN_INTENSITY;
}

/**
 * The spoken sentence for the lane's dripping eaves at this clock second, or
 * '' when the drip field is silent, the player is on open ground or the input
 * is junk. Total: any throwing input reads as ''.
 */
export function eaveSentence(seconds, area, point) {
  try {
    return eaveDrips(seconds, area, point) ? EAVE_DRIP : '';
  } catch (e) {
    return '';
  }
}
