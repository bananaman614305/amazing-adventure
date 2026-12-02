// Whether the words the player overhears are being said where the player is
// standing.
//
// The plaza has had an overheard panel since Round 151: when two NPCs fall into
// an exchange nearby, their lines appear in #overheard and are spoken once each.
// Round 167 gave that a soft audible cue. Both fire on *distance alone*, so a
// conversation overheard from the middle of the market lane looks exactly like
// one overheard from open ground — the lane's own working places (the stall, the
// crates, the barrels, the notice board, the ledger nook, the bunting strung
// across it) never enter into it. This module supplies the missing framing: the
// pure predicate "is the player standing at one of the lane's workspots while a
// pair is within earshot", plus the one line the panel adds when they are.
//
// It deliberately does *not* invent a second HUD line mechanism. The overheard
// panel already renders and speaks; this module only decides whether the framing
// line belongs on top of it, so there is exactly one place that owns that text.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random. The
// single export is total — hand-edited or hostile position data is guarded rather
// than thrown, and a non-finite range or an unusable workspot list degrades to
// the safe answer (not carrying) instead of emitting NaN into the panel.

/** The workspots the lane calls its own: where standing means "working here". */
export const LANE_WORKSPOTS = [
  // The stall the lane was built around; its counter spans x 6.8..8.0 at
  // z -23.1..-19.9 (areas.js:91), so a 1.5 m ground radius covers standing at
  // either end of it without reaching into the walkway.
  { id: 'stall', x: 7.4, z: -21.5, range: 1.5 },
  // The two crates paired against the east wall.
  { id: 'crates', x: 12.6, z: -20.3, range: 1.5 },
  // The barrel and the post at the lane's far, dark end — the stretch the ledger
  // quest sends the player down, so it is where a passing word lands closest.
  { id: 'barrel', x: 6.9, z: -24.4, range: 1.4 },
  { id: 'post', x: 13.4, z: -24.8, range: 1.4 },
  // The notice board the player can read (areas.js:473).
  { id: 'notice-board', x: 13.3, z: -23.2, range: 1.6 },
  // The nook the toll ledger is tucked behind (areas.js:462).
  { id: 'ledger-nook', x: 7.6, z: -25.0, range: 1.6 }
];

// The bunting is a workspot of a different kind: it hangs at roughly 2.7 m
// (areas.js:82-88) with no x of its own, strung across the width of the lane. A
// player under it is not "at" any one prop, so these get their own radius
// measured from the lane's centre line, and are merged into the workspot list
// rather than being folded into the props above.
//
// The strands come FIRST in the combined list. A player standing mid-lane is
// under a strand and near the crates at once, and the framing should name the
// thing overhead rather than whichever prop happens to be listed first.
export const LANE_STRAND_X = 9.5;
export const LANE_STRAND_RANGE = 1.6;
export const LANE_BUNTING_SPOTS = [
  { id: 'bunting-near', x: LANE_STRAND_X, z: -19.4, range: LANE_STRAND_RANGE },
  { id: 'bunting-mid', x: LANE_STRAND_X, z: -21.6, range: LANE_STRAND_RANGE },
  { id: 'bunting-far', x: LANE_STRAND_X, z: -23.8, range: LANE_STRAND_RANGE }
];

/** Every place in the lane that counts as standing at the work. */
export const LANE_CARRIES_SPOTS = [...LANE_BUNTING_SPOTS, ...LANE_WORKSPOTS];

/**
 * The framing the panel shows above the words. Short on purpose: it is read once
 * and then the words are the point, and it must not claim more than the predicate
 * knows (that the player is at a workspot and the pair is in earshot — not that
 * the pair is in the lane, which the ambient system does not guarantee).
 */
export const CARRIES_LINE = 'The lane carries what is said here.';

/**
 * How far the pair may be for their words to count as heard from a workspot.
 * Matches ambient.js's `canOverhear` default of 5 m: the framing must never say
 * the player is hearing something the panel itself has hidden as out of earshot.
 */
export const CARRIES_RANGE = 5;

/** A finite number, or undefined. Guards a hostile getter as well as junk types. */
function finite(value) {
  let raw;
  try {
    raw = value;
  } catch (e) {
    return undefined;
  }
  if (raw === null || raw === undefined) return undefined;
  // Number() can itself throw — a Symbol, or an object whose valueOf is a
  // hostile getter — so the conversion is inside the guard. Without this the
  // module would break its "never throws" promise on data no real caller sends
  // but a bug report or a unit test might.
  let n;
  try {
    n = Number(raw);
  } catch (e) {
    return undefined;
  }
  return Number.isFinite(n) ? n : undefined;
}

/**
 * A property read that cannot be sprung by a hostile getter: a throwing getter
 * is indistinguishable from a missing one, which is the safe answer here.
 */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/** Ground distance between a position and a spot, or undefined if either is unusable. */
function distanceTo(spot, x, z) {
  const sx = finite(read(spot, 'x'));
  const sz = finite(read(spot, 'z'));
  if (sx === undefined || sz === undefined) return undefined;
  return Math.hypot(sx - x, sz - z);
}

/**
 * True when the player stands at one of the lane's workspots while a pair is
 * close enough that their exchange is being overheard.
 *
 * `position` is any { x, z } (a Three.js Vector3 satisfies this, as does the
 * plain snapshot the ambient system already builds); `workspots` and `range` are
 * overridable so the framing can be tested and tuned without touching the
 * shipped constants. A workspot without usable numbers is skipped rather than
 * treated as a match, and an unusable pair position simply cannot be overheard.
 *
 * Returns `{ carries, line, spot }` in every case, never throws. `line` is ''
 * unless `carries` is true, so a caller can render it unconditionally.
 */
export function laneCarries(position, pairPosition, { workspots = LANE_CARRIES_SPOTS, range = CARRIES_RANGE } = {}) {
  const result = { carries: false, line: '', spot: null };

  const px = finite(read(position, 'x'));
  const pz = finite(read(position, 'z'));
  if (px === undefined || pz === undefined) return result;

  // An absent range falls back to the shipped default; a present-but-unusable
  // one means "nothing is audible from here", which is the honest answer rather
  // than a NaN comparison sliding through.
  const earshot = range === undefined || range === null ? CARRIES_RANGE : finite(range);
  if (!Number.isFinite(earshot) || earshot < 0) return result;

  const bx = finite(read(pairPosition, 'x'));
  const bz = finite(read(pairPosition, 'z'));
  if (bx === undefined || bz === undefined) return result;
  // Out of earshot means the panel has hidden the words, so there is nothing to
  // frame. Checked before the workspot scan because it is the cheaper exit.
  if (Math.hypot(bx - px, bz - pz) > earshot) return result;

  // A null/undefined list means "the caller did not say", so use the shipped
  // spots; a junk non-array means the caller passed something unusable, which
  // must degrade to no carry rather than silently falling back to a guess.
  const list = workspots === null || workspots === undefined
    ? LANE_CARRIES_SPOTS
    : (Array.isArray(workspots) ? workspots : []);
  for (const spot of list) {
    if (!spot || typeof spot !== 'object') continue;
    const radius = finite(read(spot, 'range'));
    if (radius === undefined || radius < 0) continue;
    const d = distanceTo(spot, px, pz);
    if (d === undefined) continue;
    if (d <= radius) {
      return { carries: true, line: CARRIES_LINE, spot: read(spot, 'id') ?? null };
    }
  }
  return result;
}
