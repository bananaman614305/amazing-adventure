// Why this module exists: a blind player pressing the describe key learns
// which area they stand in, but not the hour or the phase of the day cycle.
// The phase-change toast fades, so it cannot be the durable source of the
// time; the describe key is the one line a player can ask for again and
// again. The sentence names the lane lanterns burning when the caller says
// they are actually lit, which in the game is `laneLanternsShouldGlow(state,
// phase)` in areas.js: the same rule that lights the lane's lamps and picks
// the dusk toast. That rule is false in day and false at dusk/night until the
// player walks the lamp round, so a fresh save hears the phase and a lit lane
// hears the lanterns. When the lane is dark the phase is named, so the hour is
// always spoken.
//
// `timeSentence` is pure: no randomness, no clock reads, no DOM, no
// Three.js. It is a function of the seconds the caller passes in, so the
// wiring in announce.js can hold the announced sentence up against the
// world's actual state. A junk clock reads as 0 rather than NaN, and junk
// options read as no lit lane, so a caller can announce from it without a
// guard.
//
// Round 221 added a second nightly fact: the plaza lanterns, once the wick
// round trims them (`flags.wicksTrimmed`), burn steady through dusk and night
// (wickGlow in src/lamps.js scales nothing by day). The sentence names them
// when the caller passes plazaTrimmed: true, and only then; the option is
// read the same guarded way as laneLit, so junk degrades to the plain phase
// sentence.

import { clockLabel, phaseAt } from './daynight.js';

/**
 * Reads `options.laneLit` without letting a null, primitive or hostile getter
 * escape: only the literal boolean true counts as lit, so a junk options
 * argument degrades to the unlit sentence instead of throwing out of a keypress.
 */
function laneLitOf(options) {
  if (!options || typeof options !== 'object') return false;
  try {
    return options.laneLit === true;
  } catch (e) {
    return false;
  }
}

/**
 * Reads `options.plazaTrimmed` the way `laneLitOf` reads `laneLit`: only the
 * literal boolean true counts, so a null, primitive or hostile getter reads as
 * an untrimmed plaza rather than throwing out of a keypress.
 */
function plazaTrimmedOf(options) {
  if (!options || typeof options !== 'object') return false;
  try {
    return options.plazaTrimmed === true;
  } catch (e) {
    return false;
  }
}

/**
 * One spoken sentence giving the hour and the phase to a player who cannot
 * see the sky or the clock.
 *
 * @param {number} seconds  elapsed in-world seconds (any value; junk reads as 0)
 * @param {{ laneLit?: boolean, plazaTrimmed?: boolean }} [options]  whether the
 *   world actually has the lane lanterns lit (`laneLanternsShouldGlow`) and the
 *   plaza lanterns trimmed tonight (`flags.wicksTrimmed`); only true counts.
 *   Any other value reads as false.
 * @returns {string} one sentence ending in a period, never empty, never NaN.
 */
export function timeSentence(seconds, options) {
  const safeSeconds = Number.isFinite(seconds) ? seconds : 0;
  const phase = phaseAt(safeSeconds);
  const at = clockLabel(safeSeconds);
  // Neither the lane nor the trimmed plaza burns in day: a caller passing a
  // flag out of sync with the world still hears the Day phase rather than a
  // claim the world cannot back.
  const dark = phase.id !== 'day';
  const lane = laneLitOf(options) && dark;
  const plaza = plazaTrimmedOf(options) && dark;
  if (lane && plaza) {
    return `It is ${at} and the lane lanterns and the trimmed plaza lamps are burning.`;
  }
  if (lane) {
    return `It is ${at} and the lane lanterns are burning.`;
  }
  if (plaza) {
    return `It is ${at} and the trimmed plaza lamps are burning steady.`;
  }
  return `It is ${at} and the plaza is in ${phase.label}.`;
}
