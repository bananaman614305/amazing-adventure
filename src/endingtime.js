// The ending's two claims about the clock.
//
// The epilogue is the one screen a player is guaranteed to read with all the
// attention they have left, and its header promises the ending never claims
// something that did not happen. Three of its sentences broke that promise: the
// opening said the lanterns were lit whatever the hour, the closing offered the
// walk out "while the light is still good" at midnight, and both drove the claim
// from the phase alone -- so a player who finished on a fresh save, whose market
// lane is still dark until Oswin's lamp round is walked, heard "the lanterns are
// lit" about a lane that was not. The world's own rule is
// laneLanternsShouldGlow(state, phase) in areas.js -- dusk or night AND the
// laneLanternsLit flag -- the same rule the lamps and the dusk toast already
// use, so the ending can never disagree with the rendered world.
//
// This module owns the phase-and-state-dependent wording so `epilogue.js`
// composes a sentence instead of hard-coding one. It is pure and total:
// `world.js` owns the lanterns' actual light, and `daynight.js` owns what the
// clock says the phase is -- here we only translate a phase id into words that
// are true for it.
//
// The fallbacks lean the safe way on purpose. An unknown phase must never make
// the ending claim the lanterns are lit, so it reads as day; and it must never
// promise good light, so the exit reads as night. A junk state reads as a dark
// lane, so a hand-edited save can never make the ending claim a light that is
// not up. A wrong phase then produces a slightly cautious sentence rather than
// a lie.

import { phaseAt, PHASES } from './daynight.js';
import { laneLanternsShouldGlow } from './areas.js';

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
 * Whether the lane actually glows, hardened for callers that pass a junk
 * state: laneLanternsShouldGlow reaches state.flags[...] without a guard, so
 * a null or primitive state would throw out of what must be a total module.
 * Anything that is not a state object with a flags table reads as a dark
 * lane, and the dark wording stays true either way.
 */
function laneIsLit(state, phase) {
  if (!state || typeof state !== 'object' || !state.flags || typeof state.flags !== 'object') {
    return false;
  }
  return laneLanternsShouldGlow(state, phase);
}

/**
 * The opening's clause about the lanterns, as a fragment that fits
 * `...none of them were only errands. <clause>, the gate is open, and...`.
 *
 * Day reads "out until dusk": dusk has not come, so the lamps are not up, and
 * that is the honest claim. Dusk and night count as lit only when the lane
 * actually burns: `daynight.lanternsLit` lights the plaza's lamps at dusk and
 * the people are still about, but the lane's own lanterns are what the player
 * walked Oswin's round to light, and a fresh save has not lit them. A lane
 * that is still dark at dusk or night reads as "The lane is dark" -- true at
 * both hours, and never a claim that a light is up that is not. The claim is
 * gated on the same rule the lamps and the dusk toast use, keeping the spoken
 * ending honest against the rendered world.
 */
export function lanternClause(state, phase) {
  const id = phaseId(phase);
  // Unknown reads as day: never claim the lanterns are lit, so the cautious
  // wording is the day one -- "out until dusk" is true of an unknown hour too.
  if (id === null || id === 'day') return 'The lanterns are out until dusk';
  return laneIsLit(state, id) ? 'The lanterns are lit' : 'The lane is dark';
}

/**
 * The closing's clause about the walk out, as a fragment that fits
 * `...walk out through the north gate <clause>.`
 *
 * Dusk still has light in it, so the original wording stands there; night does
 * not, and the lane's own lanterns are what a late leaver actually walks by.
 * The lanterns claim is gated on laneIsLit the same way the opening's is: a
 * night finish on a dark lane walks out in the dark, not under a light that
 * is not up.
 */
export function exitLightClause(state, phase) {
  const id = phaseId(phase);
  if (id === 'day' || id === 'dusk') return 'while the light is still good';
  return laneIsLit(state, id) ? 'under the lanterns' : 'in the dark';
}

/** True when the phase id, string or clock reading is one the game knows. */
export function isKnownPhase(phase) {
  return phaseId(phase) !== null;
}
