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
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// Every export is total — a junk phase or a hostile rng degrades to a safe
// answer, never a throw and never a NaN or 'null' in a string.

/**
 * True at dusk and at night, when the lanterns are lit and the market lane
 * stays dark below them. False at dawn and day, and false on anything that
 * is not a string, so a hostile or missing phase never makes an NPC remark
 * on a light that is not up.
 */
export function lanternsAlight(phase) {
  return phase === 'dusk' || phase === 'night';
}

/** The bank of dusk observations, phrased so any plaza NPC could say them. */
const LANTERN_LINES = [
  'The lanterns have lit. Gold across the whole plaza, and the lane dark below it.',
  'Look at them go — every one of the four, at once, like they were waiting for the dusk.',
  'Gold for about a minute and then the dark takes it. Everything does that here.',
  'The lanterns are up. Four of them, steady, and the market lane staying dark on purpose.',
  'There they go. I count them every dusk, and all four answered tonight.'
];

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
 * One dusk observation, chosen by a single seeded draw. A bad rng clamps to a
 * valid bank index, so the answer is always a real line and never a throw.
 */
export function lanternOpening(rng) {
  const index = Math.floor(roll(rng) * LANTERN_LINES.length);
  return LANTERN_LINES[Math.min(LANTERN_LINES.length - 1, Math.max(0, index))];
}