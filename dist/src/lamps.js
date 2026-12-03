// The plaza's four lamp posts, and what the night looks like once someone has
// trimmed their wicks.
//
// Round 60 gave Mara a late chore: walk the plaza's wick round at dusk. The spot
// that offered it lived in areas.js as a hand-written coordinate (2.6, -6.2),
// which is not a lamp. The plaza's posts are built from a literal list in
// world.js, and a second, independently typed coordinate is exactly the kind of
// duplication that drifts: move a post, and the hotspot quietly ends up in the
// middle of the flagstones with nothing to trim. So the posts are declared here
// once. world.js builds its cylinders from this list, and the wick-round hotspot
// is derived from it, which means the hotspot cannot sit anywhere but on a real
// lamp.
//
// The glow is pure too. After the wicks are trimmed, the plaza lamps burn
// brighter for the rest of the night; deciding *how* much brighter belongs to a
// module that can be tested without a GPU, so world.js only has to read two
// scales and apply them.

import { getFlag } from './state.js';

/**
 * The four plaza lamp posts, in the order world.js has always built them
 * (south-east, south-west, north-east, north-west -- north is -Z and east is
 * +X, the compass src/compass.js fixes for the whole map). This array is now
 * the single
 * source of truth shared by world.js, which builds the posts, and the wick-round
 * hotspot, so the hotspot can never drift off a real lamp again.
 */
export const PLAZA_LAMPS = Object.freeze([
  Object.freeze({ x: 7, z: 7 }),
  Object.freeze({ x: -7, z: 7 }),
  Object.freeze({ x: 7, z: -7 }),
  Object.freeze({ x: -7, z: -7 })
]);

/**
 * The north-east post (x=7 is east, z=-7 is north) is the one the wick round
 * was always meant to be at: it is the lamp nearest the old misplaced hotspot
 * at (2.6, -6.2), so putting the hotspot on this post keeps the chore where
 * players were already being sent while making it answer from an object that
 * actually exists.
 */
export const WICKS_LAMP = Object.freeze({ x: 7, z: -7 });

/**
 * Where the wick round answers: the north-east lamp itself, with a 2.2 m reach.
 * That is deliberately a post-side hotspot and not a plaza-wide one: the post
 * collider is ±0.2 m, so 2.2 m lets the player interact from arm's reach on any
 * side of it while still refusing from the middle of the square, where the other
 * three lamps are just as close and "trim the wicks" would be a lie.
 */
export const WICKS_SPOT = Object.freeze({
  x: WICKS_LAMP.x,
  z: WICKS_LAMP.z,
  range: 2.2
});

/**
 * How much brighter the four plaza lamps burn after the player has trimmed the
 * wicks tonight. The light and the emissive bulb scale separately because a
 * lantern's visible flame and the pool of light it throws are read by different
 * graphics: turning up the fixture alone leaves the spill looking weak, and
 * turning up the spill alone leaves the glass looking dull. Both are modest on
 * purpose: this is a trimmed wick, not a bonfire.
 */
export const WICKS_GLOW = Object.freeze({ lightScale: 1.4, emissiveScale: 1.3 });

/** A scale value that is safe to multiply a light or an intensity by. */
function safeScale(value) {
  return Number.isFinite(value) ? value : 1;
}

/**
 * The plaza lamps' glow for the current state and phase.
 *
 * `trimmed` is true once the wick round's flag is set; the scales are 1 unless
 * the wicks are trimmed *and* it is dusk or night, because a trimmed lamp in
 * daylight is indistinguishable from an untrimmed one and a player who trims at
 * dusk should not see the plaza dim again the moment the phase ticks over.
 *
 * Total by contract: any state and any phase produce an object, never a throw
 * and never a NaN. The state can be junk (`undefined`, a string flags table, a
 * Proxy with a throwing getter), so the flag read is wrapped; the phase can be
 * anything at all, so it is compared by value rather than coerced.
 */
export function wickGlow(state, phase) {
  let trimmed = false;
  try {
    trimmed = Boolean(getFlag(state, 'wicksTrimmed'));
  } catch (e) {
    // A hostile state cannot claim the wicks were trimmed, so the lamps stay at
    // their normal brightness rather than the whole night lighting throwing.
    trimmed = false;
  }
  const lit = trimmed && (phase === 'dusk' || phase === 'night');
  return {
    trimmed,
    lightScale: lit ? safeScale(WICKS_GLOW.lightScale) : 1,
    emissiveScale: lit ? safeScale(WICKS_GLOW.emissiveScale) : 1
  };
}
