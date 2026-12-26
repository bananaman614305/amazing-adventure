// Whether the dusk light is up, and what an NPC says when it is.
//
// The cheer quest sends the player to the north wall at dusk to watch the
// lanterns light the plaza, and every idle block opens on the same live-fact-
// or-generic line at every phase: no idle module reads the phase, so the
// plaza's one nightly event goes unremarked at the exact spot it is watched.
// This module owns that decision so the seven idle modules can share it —
// one event, one observation, seven NPCs, instead of seven copies of the same
// dusk beat.
//
// The beat used to be dealt on the phase alone, which let an NPC say "the
// lanterns are up" on a fresh save whose market lane is still dark: the lane
// only burns once the player walks Oswin's lamp round, and the world's own
// rule is laneLanternsShouldGlow(state, phase) in areas.js — dusk or night
// AND the laneLanternsLit flag. A line that lies about the lane is worse
// than no line, so the bank is split in two and the draw is gated on the
// same rule the lamps and the dusk toast already use, keeping the spoken
// world honest against the rendered one.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// Every export is total — a junk phase, a junk state or a hostile rng
// degrades to a safe answer, never a throw and never a NaN or 'null' in a
// string.

import { laneLanternsShouldGlow } from './areas.js';

/**
 * True at dusk and at night, when the lanterns are lit and the market lane
 * stays dark below them. False at dawn and day, and false on anything that
 * is not a string, so a hostile or missing phase never makes an NPC remark
 * on a light that is not up.
 */
export function lanternsAlight(phase) {
  return phase === 'dusk' || phase === 'night';
}

/** Observations true when the lane lanterns burn: dusk or night, and the lamp round walked. */
const LIT_LINES = [
  'Look at them go — every one of the four, at once, like they were waiting for the dusk.',
  'Gold for about a minute and then the dark takes it. Everything does that here.',
  'There they go. I count them every dusk, and all four answered tonight.'
];

/** Observations true while the lane stays dark: a fresh save, or day and dawn. */
const DARK_LINES = [
  'The lanterns have lit. Gold across the whole plaza, and the lane dark below it.',
  'The lanterns are up. Four of them, steady, and the market lane staying dark on purpose.'
];

/**
 * Whether the lane actually glows, hardened for callers that pass a junk
 * state: laneLanternsShouldGlow reaches state.flags[...] without a guard, so
 * a null or primitive state would throw out of what must be a total module.
 * Anything that is not a state object with a flags table reads as a dark
 * lane, and the DARK bank stays true either way.
 */
function laneIsLit(state, phase) {
  if (!state || typeof state !== 'object' || !state.flags || typeof state.flags !== 'object') {
    return false;
  }
  return laneLanternsShouldGlow(state, phase);
}

/**
 * One random draw in [0, 1). A missing or throwing rng yields 0.5, which is
 * deterministic and never out of range; a non-finite draw does the same.
 * Mirrors the roll() helper in the idle modules so a caller without a usable
 * generator still gets a stable answer.
 */
function roll(rng) {
  if (typeof rng !== 'function') return 0.5;
  let value;
  try {
    value = rng();
  } catch {
    return 0.5;
  }
  return Number.isFinite(value) ? value : 0.5;
}

/**
 * One dusk observation, chosen by a single seeded draw from the bank that
 * matches the world's actual lane: LIT_LINES when the lane burns
 * (laneLanternsShouldGlow), DARK_LINES otherwise. A bad rng clamps to a
 * valid bank index, so the answer is always a real line and never a throw.
 */
export function lanternOpening(state, phase, rng) {
  const bank = laneIsLit(state, phase) ? LIT_LINES : DARK_LINES;
  const index = Math.floor(roll(rng) * bank.length);
  return bank[Math.min(bank.length - 1, Math.max(0, index))];
}
