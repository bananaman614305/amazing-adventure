// Whether the player can hitch Oswin's rope across the lane's middle bunting
// strand, and what that one-time repair does.
//
// Oswin's stall sold a coil of rope from round 76 on, and until now nothing in
// the world ever asked what it was for: the rope cost coins and sat in the pack
// as a receipt. The lane's middle bunting strand is the obvious answer -- it has
// hung low and sagging since the lane was built -- so this module is the rule
// for standing under that strand with the rope in hand and making it taut.
//
// It is deliberately a one-time, one-way repair. There is no dawn reset and no
// restock: the rope is spent, the flag says the knot was tied, and the strand
// hangs square from then on. It pays no standing and no coins, because the
// reward is the change the player can see overhead, not a number in a table.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random. The
// exported functions are total -- junk state, hostile getters and a flags table
// that refuses writes degrade to the safe answer rather than throwing or
// emitting NaN.
//
// The mutating export follows the house rule in lanehelp.js: pay-then-consume,
// guarded both ways round. The rope is removed first, and only a flag that
// really stuck leaves it spent; if writing the flag fails, the rope is put back
// and the repair is refused, so there is no state in which a refusal still cost
// the player their rope.

import { LANE_BUNTING_SPOTS } from './lanecarries.js';
import { hasItem, setFlag, addItem, removeItem } from './state.js';

/** The item the repair spends. The rope Oswin sells at his stall. */
export const BUNTING_REPAIR_ITEM = 'rope';

/** The one-time flag that remembers the strand was made taut. */
export const BUNTING_REPAIR_FLAG = 'laneBuntingHitched';

/** The line spoken when the rope is hitched. */
export const BUNTING_REPAIR_LINE =
  'You string Oswin’s rope taut across the lane and knot it at both ends. The bunting hangs square for the first time in an age.';

/** The mid strand is the one the repair reaches: the lowest of the three. */
const MID_SPOT_ID = 'bunting-mid';

/** A finite number, or undefined. Guards a hostile getter as well as junk types. */
function finite(value) {
  let raw;
  try {
    raw = value;
  } catch (e) {
    return undefined;
  }
  if (raw === null || raw === undefined) return undefined;
  let n;
  try {
    n = Number(raw);
  } catch (e) {
    return undefined;
  }
  return Number.isFinite(n) ? n : undefined;
}

/** A property read that cannot be sprung by a throwing getter. */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/**
 * Where the strand is: `{ x, z, reach }`, resolved from lanecarries.js so the
 * prompt, the action and a browser check cannot disagree about the point. The
 * reach carries no slack: feet under the strand, not merely in its neighbourhood.
 * Reports null when the table no longer has the spot rather than inventing one.
 */
export function buntingRepairPoint() {
  const spots = Array.isArray(LANE_BUNTING_SPOTS) ? LANE_BUNTING_SPOTS : [];
  const spot = spots.find((candidate) => read(candidate, 'id') === MID_SPOT_ID) || null;
  if (!spot) return null;
  const x = finite(read(spot, 'x'));
  const z = finite(read(spot, 'z'));
  if (x === undefined || z === undefined) return null;
  const range = finite(read(spot, 'range'));
  return { x, z, reach: range === undefined || range < 0 ? 0 : range };
}

/**
 * Standing under the strand, as `{ x, z, radius, distance }`, or null when the
 * player is not. A junk or hostile position is the safe answer: not here.
 */
export function buntingRepairAt(position) {
  const point = buntingRepairPoint();
  if (!point) return null;
  const px = finite(read(position, 'x'));
  const pz = finite(read(position, 'z'));
  if (px === undefined || pz === undefined) return null;
  const distance = Math.hypot(point.x - px, point.z - pz);
  if (!Number.isFinite(distance) || distance > point.reach) return null;
  return { x: point.x, z: point.z, radius: point.reach, distance };
}

/** Whether the state is safe to read and write. Same rule as lanehelp.js. */
function usableState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) return false;
  const flags = read(state, 'flags');
  if (!flags || typeof flags !== 'object' || Array.isArray(flags)) return false;
  if (!Array.isArray(read(state, 'inventory'))) return false;
  return true;
}

/** Whether writing the one-time flag would actually stick (advisory probe). */
function canWriteFlag(flags, flag) {
  try {
    const descriptor = Object.getOwnPropertyDescriptor(flags, flag);
    if (descriptor) {
      return descriptor.writable === true || typeof descriptor.set === 'function';
    }
    return Object.isExtensible(flags) !== false;
  } catch (e) {
    return false;
  }
}

/** Whether the strand has already been hitched taut. */
export function buntingRepairDone(state) {
  const flags = read(state, 'flags');
  if (!flags || typeof flags !== 'object') return false;
  return read(flags, BUNTING_REPAIR_FLAG) === true;
}

/** Whether the player carries the rope. A hostile state answers "no". */
function carriesRope(state) {
  try {
    return hasItem(state, BUNTING_REPAIR_ITEM) === true;
  } catch (e) {
    return false;
  }
}

/**
 * Whether the repair can be done right now, and if not, why. The reason is a
 * whole sentence the caller can show or speak unchanged, and the order of the
 * refusals is the order a player would meet them: wrong place, wrong state,
 * already done, no rope to do it with, and a state that would not keep the knot.
 */
export function canHitchRope(state, position) {
  if (!buntingRepairAt(position)) return { ok: false, reason: 'There is nothing here to mend.' };
  if (!usableState(state)) return { ok: false, reason: 'You cannot mend the bunting right now.' };
  if (buntingRepairDone(state)) return { ok: false, reason: 'The bunting already hangs taut.' };
  if (!carriesRope(state)) return { ok: false, reason: 'You have no rope to string with.' };
  if (!canWriteFlag(read(state, 'flags'), BUNTING_REPAIR_FLAG)) {
    return { ok: false, reason: 'You cannot mend the bunting right now.' };
  }
  return { ok: true, reason: '' };
}

/**
 * Strings the rope: spends the coil and ties the knot, returning what changed.
 * On a refusal it returns the same owning sentence canHitchRope would. If the
 * flag write does not stick after the rope is gone, the rope is put back and
 * the attempt is refused, so the player never pays for a repair that did not
 * happen. The caller owns the clock, and this repair costs no time.
 */
export function hitchRope(state, position) {
  const check = canHitchRope(state, position);
  if (!check.ok) return { changed: false, message: check.reason };
  let spent = false;
  try {
    spent = removeItem(state, BUNTING_REPAIR_ITEM) === true;
  } catch (e) {
    spent = false;
  }
  if (!spent) return { changed: false, message: 'You have no rope to string with.' };
  let stuck = false;
  try {
    setFlag(state, BUNTING_REPAIR_FLAG, true);
    stuck = read(read(state, 'flags'), BUNTING_REPAIR_FLAG) === true;
  } catch (e) {
    stuck = false;
  }
  if (!stuck) {
    try {
      addItem(state, BUNTING_REPAIR_ITEM);
    } catch (e) {
      // A table that throws on the restore too leaves the rope short; the
      // refusal still tells the truth about what happened.
    }
    return { changed: false, message: 'The knot did not hold, and nothing changed.' };
  }
  return { changed: true, message: BUNTING_REPAIR_LINE };
}

/**
 * The prompt line: what the player can do here, or '' for anywhere else, an
 * unusable state, a strand already hitched, or a pack without a rope in it.
 */
export function buntingRepairHint(state, position) {
  if (!buntingRepairAt(position)) return '';
  if (!usableState(state)) return '';
  if (buntingRepairDone(state)) return '';
  if (!carriesRope(state)) return '';
  return 'string a fresh rope across the bunting';
}
