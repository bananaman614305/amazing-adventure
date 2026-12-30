// Where the lane's covered readings stop: under the canopy or out in the open.
//
// Round 251 gave the market lane a roof, round 254 taught the HUD pill and the
// describe key that the rain is on it, round 256 gave the covered deck its own
// damp finish and round 257-260 gave the spoken key its damp-floor, eave-drip,
// soaked-paving and puddle sentences. Every one of those rules keyed on the
// area name alone: anything inside the lane rectangle read as roofed. But the
// canopy only spans the lane's middle (laneCeiling.js laneCeilingSpan, from
// z -24.4 to -18.4): the gate approach at the south end and the far dark end at
// the north are open sky under the same area label. A player standing there
// heard "Light rain is falling on the roof." and saw the rain hit them.
//
// This module is the one positional rule those announce modules ask: is this
// spot in the lane under the canopy (rainCoveredPoint) or in an open end? The
// box is the one raincover.js already defines from the ceiling span and eave
// overhang, the same box the rain streaks are hidden by and the covered deck's
// finish reads -- so the spoken reading and the visible floor cannot disagree.
//
// Two decisions are worth the words.
//
// 1. A missing position keeps the old answer. Callers that only know the area
//    (older tools, tests, a hand-built describe) pass no point, and they get
//    the area-only rule they always had, byte-identical. A point is honoured
//    only when both coordinates are finite numbers; a broken position therefore
//    falls back to the area's answer rather than flipping the whole lane to
//    open sky.
//
// 2. Everything is total. A hostile point object whose getters throw, a boxed
//    String area, a prototype key, a number -- none of them throw and none of
//    them turn into a covered spot by accident. No Three.js, no DOM, no clock
//    reads, no Math.random.
import { rainCoveredPoint } from './raincover.js';

/**
 * The usable {x, z} of a position hint, or null when none was given or the
 * coordinates are not finite numbers. Total: a hostile object reads as null.
 */
export function lanePoint(point) {
  try {
    if (!point) return null;
    const x = point.x;
    const z = point.z;
    if (typeof x !== 'number' || !Number.isFinite(x)) return null;
    if (typeof z !== 'number' || !Number.isFinite(z)) return null;
    return { x, z };
  } catch (e) {
    return null;
  }
}

/**
 * Whether the player's spot is under the lane canopy: true in the literal
 * 'lane' area when the point is covered, or when no usable point was supplied
 * (the old area-only answer). Every other area is false. Total.
 */
export function laneCovered(area, point) {
  if (area !== 'lane') return false;
  const p = lanePoint(point);
  if (!p) return true;
  try {
    return rainCoveredPoint(p.x, p.z);
  } catch (e) {
    return true;
  }
}

/**
 * Whether the player stands in an open end of the lane: in the literal 'lane'
 * area with a usable point outside the canopy footprint. No point, a junk point
 * or any other area is false. Total.
 */
export function laneOpen(area, point) {
  if (area !== 'lane') return false;
  const p = lanePoint(point);
  if (!p) return false;
  try {
    return !rainCoveredPoint(p.x, p.z);
  } catch (e) {
    return false;
  }
}
