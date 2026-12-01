// How much the plaza's north wall muffles the market-lane crowd murmur.
//
// The lane bed (crowd-murmur.js) fades with distance, which is the right model
// for a listener standing in the lane. It is the wrong model for a listener
// standing in the plaza. The wall between them is real geometry, and stone does
// not care how many metres of air are behind it: a spot dead behind the wall a
// few metres from the gate attenuates like the gateway itself under a pure
// distance rule, and that is audibly wrong — the lane should go flat and shut
// behind the wall, then leap back to full as the listener lines up with the
// opening.
//
// So this module answers one question: given a listener at (x, z), what
// fraction of the unoccluded murmur survives the wall? It is a plain gain
// multiplier rather than a filter because the wall does not change the
// character of the sound — it is the same low, diffuse market noise, only
// quieter — and the audio graph already owns a single gain node for the bed.
// A filter would mean a second node, a second set of coefficients and a second
// thing to keep in sync with the geometry; a scalar keeps the wall's answer
// composable with every other gain in the chain by simple multiplication.
//
// The module imports LANE from areas.js for the default lane rectangle, so the
// wall's answer and the gateway's own geometry cannot drift apart: both read
// the same span. The distance model of crowd-murmur.js is deliberately not
// imported — this module re-derives the nearest-point-to-rectangle maths, so a
// change to how the bed fades cannot silently move the wall. No Three.js, no
// DOM, no Math.random, no clock. Every export is total: non-finite input yields
// the safe "nothing is blocking" value (1), never NaN, never a throw.

import { GATE, LANE } from './areas.js';

/**
 * The gate opening in the north wall, taken from areas.js's GATE.
 *
 * The opening is one piece of world geometry, owned by the module that also
 * decides where the lane begins; a second copy here is the sort of drift that
 * makes a check pass while the game says something else. It is a frozen copy
 * with just the three fields the wall maths reads, so this module never exposes
 * areas.js's mutable-looking GATE object as its own constant.
 */
export const GATE_OPENING = Object.freeze({ minX: GATE.minX, maxX: GATE.maxX, z: GATE.z });

/**
 * Fraction of the unoccluded murmur that reaches a listener through the wall.
 *
 * Chosen at 0.35: high enough that the lane is still present behind the wall
 * (the plaza never goes dead just because the player stepped two metres west of
 * the gateway), low enough that crossing into the wall's shadow is an obvious
 * step down rather than a subtle one. Between 0.2 and 0.6 as required, and a
 * plain scalar rather than a filter for the reasons in the header.
 */
export const MURMUR_OCCLUDED_GAIN = 0.35;

/**
 * The wall's horizontal span: the plaza's full north edge, from x -17 to 17.
 *
 * Exported for checks and for callers that want to reason about the wall as
 * geometry (e.g. a test that samples points either side of it). The occlusion
 * rules do not branch on it, because every listener the game can report is
 * inside the plaza or the lane, both of which lie within it.
 */
export const WALL_SPAN = Object.freeze({ minX: -17, maxX: 17 });

// The lane's ground rectangle (areas.js). The wall maths only needs it to find
// the nearest lane point to project the listener onto, before asking whether
// the straight line from there passes through the opening.
const DEFAULT_LANE = LANE;

/**
 * Coerce a listener coordinate, or NaN when it is not a usable number.
 *
 * `Number(null)` is 0 and `Number('')` is 0, so a plain `Number()` coercion
 * would let a missing position masquerade as the finite, meaningful coordinate
 * 0 — which is a real plaza spot, and would come back occluded. A broken
 * coordinate must read as broken, so null, empty strings, booleans and anything
 * that does not coerce to a finite number are all treated as NaN here.
 */
function coordOrNaN(value) {
  if (value === null || value === undefined || typeof value === 'boolean') return NaN;
  if (typeof value === 'string' && value.trim() === '') return NaN;
  return Number(value);
}

function finiteOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** A rectangle object that is safe to read bounds from; null when malformed. */
function laneOr(opts) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const rect = o.lane && typeof o.lane === 'object' ? o.lane : DEFAULT_LANE;
  return rect;
}

/**
 * Where the segment a→b crosses the horizontal plane z = planeZ, as an x value.
 *
 * Returns null when the segment never crosses (both endpoints strictly on the
 * same side of the plane), when it is degenerate (a and b coincide, so there is
 * no direction to cross along), or when any input is non-finite. Bounds are
 * inclusive and the tie-break is: an endpoint lying exactly on the plane counts
 * as a crossing (the segment touches the wall plane), and when both endpoints
 * lie on the plane the segment is treated as degenerate and returns null — with
 * no change in z there is no well-defined single crossing point.
 */
export function crossingX(ax, az, bx, bz, planeZ) {
  const x0 = coordOrNaN(ax);
  const z0 = coordOrNaN(az);
  const x1 = coordOrNaN(bx);
  const z1 = coordOrNaN(bz);
  const pz = coordOrNaN(planeZ);
  if (!Number.isFinite(x0) || !Number.isFinite(z0)
    || !Number.isFinite(x1) || !Number.isFinite(z1) || !Number.isFinite(pz)) {
    return null;
  }
  const dz = z1 - z0;
  // A degenerate segment (no change in z) never crosses a horizontal plane in a
  // way that yields a unique x, even when it lies on the plane.
  if (dz === 0) return null;
  const t = (pz - z0) / dz;
  // Inclusive bounds: touching the plane at an endpoint is a crossing.
  if (t < 0 || t > 1) return null;
  const x = x0 + t * (x1 - x0);
  return Number.isFinite(x) ? x : null;
}

/**
 * True only when the segment a→b passes through the open gateway.
 *
 * That means it crosses the wall plane at some x inside the opening span,
 * inclusive of the jambs, so a line grazing the gate edge counts as through the
 * gap rather than blocked by stone. A malformed `opening` (not an object, or
 * non-finite bounds), a missing crossing, or non-finite coordinates all give
 * false — the conservative answer is "blocked", never "audible".
 */
export function linePassesGate(ax, az, bx, bz, opening = GATE_OPENING) {
  const op = (opening && typeof opening === 'object') ? opening : GATE_OPENING;
  const minX = finiteOr(op.minX, NaN);
  const maxX = finiteOr(op.maxX, NaN);
  const planeZ = finiteOr(op.z, NaN);
  if (!Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(planeZ)) return false;
  const x = crossingX(ax, az, bx, bz, planeZ);
  if (x === null) return false;
  return x >= minX && x <= maxX;
}

/** The nearest point of an axis-aligned rectangle to (x, z); a point on it stays. */
function nearestPointOnRect(x, z, rect) {
  const cx = Math.min(rect.maxX, Math.max(rect.minX, x));
  const cz = Math.min(rect.maxZ, Math.max(rect.minZ, z));
  return { x: cx, z: cz };
}

/**
 * The occlusion gain multiplier for a listener at (x, z), in
 * [MURMUR_OCCLUDED_GAIN, 1].
 *
 * The rules, in the order they are applied:
 *  - Non-finite listener coordinates => 1. A broken position must not invent
 *    silence, so the failure mode is "nothing is blocking".
 *  - Listener in the lane or in the gateway throat (z <= opening.z, which
 *    covers the lane and the 0.5 m of throat between the wall plane and the
 *    lane's south edge) => 1. There is no wall between it and the crowd,
 *    whatever it lines up with.
 *  - Listener south of the wall (z > opening.z): project to the nearest point
 *    of the lane rectangle and return 1 when the straight line from the
 *    listener to that point crosses the wall plane inside the gate opening,
 *    else MURMUR_OCCLUDED_GAIN. Projecting to the lane means a listener facing
 *    the lane's nearest corner is judged on the line to that corner, which is
 *    the way the sound actually arrives rather than a line to the gate centre.
 * A listener already in the lane is never muffled; the wall only ever stands
 * between the plaza and the lane, never inside the lane itself.
 *
 * `opts` may carry `{ opening, lane }` overrides for tests; a malformed opts
 * object is guarded the way crowd-murmur.js guards its own, and a malformed
 * override falls back to the real geometry rather than inventing a doorway.
 */
export function murmurOcclusion(x, z, opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  // A malformed override falls back to the real gate rather than being trusted:
  // a caller that passes half an opening is a caller bug, and the safe thing is
  // the wall that is actually in the world, not a gate that silently vanishes.
  const candidate = (o.opening && typeof o.opening === 'object') ? o.opening : null;
  const opening = candidate
    && Number.isFinite(Number(candidate.minX))
    && Number.isFinite(Number(candidate.maxX))
    && Number.isFinite(Number(candidate.z))
    ? candidate
    : GATE_OPENING;
  const planeZ = finiteOr(opening.z, GATE_OPENING.z);
  const px = coordOrNaN(x);
  const pz = coordOrNaN(z);
  if (!Number.isFinite(px) || !Number.isFinite(pz)) return 1;
  // On the lane side, or in the throat between the wall plane and the lane's
  // south edge, nothing separates the listener from the crowd.
  if (pz <= planeZ) return 1;
  const rect = laneOr(o);
  const minX = finiteOr(rect.minX, DEFAULT_LANE.minX);
  const maxX = finiteOr(rect.maxX, DEFAULT_LANE.maxX);
  const minZ = finiteOr(rect.minZ, DEFAULT_LANE.minZ);
  const maxZ = finiteOr(rect.maxZ, DEFAULT_LANE.maxZ);
  const target = nearestPointOnRect(px, pz, { minX, maxX, minZ, maxZ });
  const through = linePassesGate(px, pz, target.x, target.z, opening);
  return through ? 1 : MURMUR_OCCLUDED_GAIN;
}

/**
 * Convenience wrapper: the occluded bed gain for a listener at (x, z).
 *
 * Multiplies `opts.base` (default 1) by `murmurOcclusion`, then clamps into
 * [0, maxGain] when `opts.maxGain` is finite and non-negative, so a caller that
 * owns an audibility ceiling can pass it through rather than clamping itself.
 * With no ceiling the product is returned, but never below 0: a gain node fed a
 * negative value is a click at best, so a negative or non-finite `base` is
 * treated as 0 rather than passed through. Total for every input.
 */
export function occludedMurmurGain(x, z, opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  // `base` is a gain, so its meaningful range starts at 0: negative is not
  // "quieter than silent", it is a broken caller, and the safe read is silence.
  const raw = finiteOr(o.base, 1);
  const base = raw > 0 ? raw : 0;
  const gain = base * murmurOcclusion(x, z, o);
  const cap = Number(o.maxGain);
  if (Number.isFinite(cap) && cap >= 0) return Math.max(0, Math.min(cap, gain));
  return gain;
}
