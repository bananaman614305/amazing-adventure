// Which ground stays dry under the lane canopy, and how wet it still gets.
//
// Round 251 gave the market lane a real roof: the rain bed muffles under it,
// the HUD pill says "Rain on the roof", the describe key says "on the roof" and
// the eaves drip. The ground, though, was still area-blind: the whole lane floor
// drank the open-sky wetness (src/wetness.js), so walking under the roof in a
// shower left the cobbles as glossy as the open plaza, and the player's
// footsteps kept their soaked timbre under a shelter that was visibly holding
// the rain off. This module is the pure rule that ties the canopy (its span and
// eave overhang, from laneceiling.js) to the ground wetness the floor finish
// and the wet-step sound already read.
//
// Three decisions are worth the words.
//
// 1. The covered footprint is the canopy's own, eave overhang included. The
//    roof planes run from LANE.minX - LANE_EAVE_OVERHANG to LANE.maxX +
//    LANE_EAVE_OVERHANG across the lane, and from laneCeilingSpan().minZ to
//    .maxZ along it: the gate approach and the far dark end are open sky, the
//    same ends the canopy itself leaves open. Deriving the box from the same
//    constants the geometry uses means the dry ground and the roof above it
//    cannot disagree if either moves.
//
// 2. Covered ground is not bone dry: it is damp. A roof shelters the stone from
//    most of the rain but not all of it -- blown drops, drips off the eaves,
//    runoff -- so the covered wetness is the open-sky wetness scaled by the
//    same covered factor the rain bed already uses (rainbed.js
//    RAIN_BED_COVERED_FACTOR, 0.35). The averaging in surfaceWetness() is
//    linear in the rain input, so multiplying by the factor is exactly the
//    "35 % of the rain reaches the ground" model rather than an approximation
//    of it: covered ground wets at a third of the open rate and dries at the
//    same rate once the shower passes.
//
// 3. Everything is total and deterministic. Point checks read only the authored
//    constants; a junk coordinate reads as open ground (the old behaviour), so
//    a broken position can never make the whole world dry. No clock reads, no
//    randomness, no Three.js, no DOM. It imports the areas, the ceiling span,
//    the wetness rule and the covered factor -- nothing else.
import { LANE } from './areas.js';
import { LANE_EAVE_OVERHANG, laneCeilingSpan } from './laneceiling.js';
import { surfaceWetness } from './wetness.js';
import { rainCoverFactor } from './rainbed.js';

/** The factor the covered lane applies to its own rain input (rainbed.js). */
export const RAIN_COVER_FACTOR = rainCoverFactor('lane');

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * The footprint the lane canopy covers on the ground: the lane's x span plus
 * the eave overhang on each side, and the ceiling's z span. Total: junk
 * constants fall back to the lane rectangle itself (no overhang, whole lane).
 */
export function rainCoverBox() {
  const overhang = finiteNumber(LANE_EAVE_OVERHANG) ? Math.abs(LANE_EAVE_OVERHANG) : 0;
  const span = laneCeilingSpan();
  return {
    minX: LANE.minX - overhang,
    maxX: LANE.maxX + overhang,
    minZ: span.minZ,
    maxZ: span.maxZ
  };
}

/**
 * Whether the ground at (x, z) sits under the canopy. The box is closed: a
 * point on the eave line is sheltered by the eave. A non-finite or non-number
 * coordinate reads as open ground.
 */
export function rainCoveredPoint(x, z) {
  if (!finiteNumber(x) || !finiteNumber(z)) return false;
  const box = rainCoverBox();
  return x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ;
}

/**
 * How much of the rain reaches the ground at (x, z): the covered factor under
 * the canopy, 1 in the open. Junk coordinates read as open (1).
 */
export function coverFactorAt(x, z) {
  if (!rainCoveredPoint(x, z)) return 1;
  return finiteNumber(RAIN_COVER_FACTOR) ? RAIN_COVER_FACTOR : 1;
}

/**
 * The wetness the ground at (x, z) should wear at this clock second: the
 * open-sky surfaceWetness(seconds) scaled by coverFactorAt(x, z), in [0, 1].
 * A junk second reads as dry, as surfaceWetness() already decides.
 */
export function groundWetness(seconds, x, z) {
  const open = surfaceWetness(seconds);
  const factor = coverFactorAt(x, z);
  const value = open * factor;
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * The wetness the covered deck of the lane floor wears: the open-sky wetness
 * scaled by RAIN_COVER_FACTOR. This is the lane-floor material's rule, the
 * counterpart of surfaceWetness(seconds) for the plaza and the open lane ends.
 */
export function coveredFloorWetness(seconds) {
  const open = surfaceWetness(seconds);
  const value = open * (finiteNumber(RAIN_COVER_FACTOR) ? RAIN_COVER_FACTOR : 1);
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}
