// The ending's two claims about the clock.
//
// The epilogue is the one screen a player is guaranteed to read with all the
// attention they have left, and its header promises the ending never claims
// something that did not happen. Two of its sentences broke that promise: the
// opening said the lanterns were lit whatever the hour, and the closing offered
// the walk out "while the light is still good" at midnight. Both were fixed
// strings written before the clock existed in that code path.
//
// This module owns the phase-dependent wording so `epilogue.js` composes a
// sentence instead of hard-coding one. It is pure and total: `world.js` owns the
// lanterns' actual light, and `daynight.js` owns what the clock says the phase
// is -- here we only translate a phase id into words that are true for it.
//
// The fallbacks lean the safe way on purpose. An unknown phase must never make
// the ending claim the lanterns are lit, so it reads as day; and it must never
// promise good light, so the exit reads as night. A wrong phase then produces a
// slightly cautious sentence rather than a lie.

import { phaseAt, PHASES } from './daynight.js';

const KNOWN_IDS = new Set(PHASES.map((phase) => phase.id));

/**
 * The phase id a caller handed us, or null. Accepts the object `phaseAt`
 * returns, a bare id string, or a clock reading in seconds; anything else --
 * including an object whose `id` getter throws -- is unknown rather than fatal.
 */
function phaseId(phase) {
  try {
    if (typeof phase === 'string') {
      const id = phase.trim().toLowerCase();
      return KNOWN_IDS.has(id) ? id : null;
    }
    if (typeof phase === 'number') {
      // A clock reading is the most useful thing a caller can pass, but a NaN or
      // an Infinity tells us nothing, and phaseAt would answer "day" for it --
      // which is exactly the wrong guess for a sentence about lanterns.
      return Number.isFinite(phase) ? phaseAt(phase).id : null;
    }
    if (phase && typeof phase === 'object') {
      const id = phase.id;
      if (typeof id === 'string') {
        const lowered = id.trim().toLowerCase();
        return KNOWN_IDS.has(lowered) ? lowered : null;
      }
    }
  } catch {
    // A hostile getter is an unknown phase, not an error to propagate into the
    // ending screen.
  }
  return null;
}

/**
 * The opening's clause about the lanterns, as a fragment that fits
 * `...none of them were only errands. <clause>, the gate is open, and...`.
 *
 * Dusk counts as lit: `daynight.lanternsLit` lights them at dusk and the people
 * are still about, so "out until dusk" would be false the moment dusk began.
 */
export function lanternClause(phase) {
  const id = phaseId(phase);
  return id === 'dusk' || id === 'night'
    ? 'The lanterns are lit'
    : 'The lanterns are out until dusk';
}

/**
 * The closing's clause about the walk out, as a fragment that fits
 * `...walk out through the north gate <clause>.`
 *
 * Dusk still has light in it, so the original wording stands there; night does
 * not, and the lane's own lanterns are what a late leaver actually walks by.
 */
export function exitLightClause(phase) {
  const id = phaseId(phase);
  return id === 'day' || id === 'dusk'
    ? 'while the light is still good'
    : 'under the lanterns';
}

/** True when the phase id, string or clock reading is one the game knows. */
export function isKnownPhase(phase) {
  return phaseId(phase) !== null;
}
