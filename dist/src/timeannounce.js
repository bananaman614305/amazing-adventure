// Why this module exists: a blind player pressing the describe key learns
// which area they stand in, but not the hour or the phase of the day cycle.
// The phase-change toast fades, so it cannot be the durable source of the
// time; the describe key is the one line a player can ask for again and
// again. The sentence names the lane lanterns burning because that is a
// fact the world tracks (`lanternsLit` in daynight.js) and a blind player
// at dusk otherwise hears nothing about the light changing around them.
//
// `timeSentence` is pure: no randomness, no clock reads, no DOM, no
// Three.js. It is a function of the seconds the caller passes in, so the
// wiring in announce.js can hold the announced sentence up against the
// world's actual state. A junk clock reads as 0 rather than NaN, so a
// caller can announce from it without a guard.

import { clockLabel, phaseAt } from './daynight.js';

/**
 * One spoken sentence giving the hour and the phase to a player who cannot
 * see the sky or the clock.
 *
 * @param {number} seconds  elapsed in-world seconds (any value; junk reads as 0)
 * @param {{ laneLit?: boolean }} [options]  whether the world currently has
 *   the lane lanterns lit (dusk/night). Non-boolean values read as false.
 * @returns {string} one sentence ending in a period, never empty, never NaN.
 */
export function timeSentence(seconds, { laneLit = false } = {}) {
  const safeSeconds = Number.isFinite(seconds) ? seconds : 0;
  const safeLaneLit = laneLit === true;
  const phase = phaseAt(safeSeconds);
  const at = clockLabel(safeSeconds);
  if (safeLaneLit && phase.id !== 'day') {
    return `It is ${at} and the lane lanterns are burning.`;
  }
  return `It is ${at} and the plaza is in ${phase.label}.`;
}
