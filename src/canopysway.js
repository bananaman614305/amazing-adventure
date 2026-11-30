// The lean of a tree canopy, decided without a GPU.
//
// A canopy that never moves reads as a model: the treeline holds a rigid green
// silhouette while the grass tufts and the bunting answer the wind, and the
// mismatch is the diorama tell the rest of the wind field exists to avoid. The
// world already has one shared wind field (src/wind.js) that every blade and
// pennant samples, so the canopies should draw from that same air rather than
// invent their own breeze: a gust then crosses the plaza and the treeline
// together instead of happening in one corner of the scene.
//
// What the shared field cannot supply is individuality. A row of canopies given
// the same phase leans as one rigid sheet, which is the diorama look all over
// again. Each tree therefore carries its own fixed, seeded phase offset (see
// {@link canopyswayPhase}), like the flags in src/flutter.js. Because the offset
// depends only on a tree's index, a saved world and a fresh boot agree, and no
// tree changes its mind between sessions.
//
// The motion is a stack of incommensurate sines at slow, unrelated periods, so
// the sway wanders rather than looping visibly and a heavy canopy still looks
// heavy. Every channel is normalised by its weight total and multiplied by a
// strength clamped to [0, 1], so no gust -- however hard it is driven -- can
// push a canopy past {@link CANOPYSWAY_MAX_LEAN}, past
// {@link CANOPYSWAY_MAX_TWIST}, or rotate it far enough to turn inside out.
//
// Everything here is pure: no Three.js, no DOM, no clock, no Math.random, no
// imports. `world.js` turns the returned angles and axis into per-frame mesh
// rotations, while the bounds, determinism and junk behaviour are pinned by
// unit tests without a GPU.

/**
 * Fixed seed for the per-tree phase offsets. Constant so every boot hands the
 * same tree the same offset, and so a test can pin the spread of a treeline.
 */
export const CANOPYSWAY_SEED = 0x4c1a7d;

/**
 * Largest lean about the horizontal downwind axis, in radians (~2.9 degrees).
 * A canopy is a heavy thing anchored to a trunk: this is a visible tip at the
 * silhouette, not the fold-over of a grass blade.
 */
export const CANOPYSWAY_MAX_LEAN = 0.05;

/**
 * Largest twist about the trunk's vertical axis, in radians (~1.7 degrees).
 * Smaller than the lean so a canopy rocks and turns a little rather than
 * spinning on its trunk.
 */
export const CANOPYSWAY_MAX_TWIST = 0.03;

/**
 * Seconds per cycle of the lean waves. 6.7, 11.3 and 19.1 share no small common
 * multiple, so their sum never visibly repeats on a human timescale; the
 * longest is slow enough to read as the weight of the crown settling.
 */
export const CANOPYSWAY_LEAN_PERIOD_A = 6.7;
export const CANOPYSWAY_LEAN_PERIOD_B = 11.3;
export const CANOPYSWAY_LEAN_PERIOD_C = 19.1;

/**
 * Seconds per cycle of the twist waves. Deliberately different from the lean
 * set (4.9, 8.3, 13.7) so the turn does not rise and fall in time with the tip:
 * a canopy that did would look hinged rather than blown.
 */
export const CANOPYSWAY_TWIST_PERIOD_A = 4.9;
export const CANOPYSWAY_TWIST_PERIOD_B = 8.3;
export const CANOPYSWAY_TWIST_PERIOD_C = 13.7;

/**
 * The axis used when the wind direction is missing or degenerate: rotating
 * about -z tips the canopy along +x, matching the wind field's own fallback
 * direction. Frozen so a caller cannot rewrite the shared default.
 */
export const CANOPYSWAY_DEFAULT_AXIS = Object.freeze({ x: 0, y: 0, z: -1 });

/** A small deterministic PRNG (mulberry32). Copied from the other pure modules
 *  rather than imported, so `canopysway.js` stays independent of them. Junk
 *  seeds read as 0 instead of throwing on the bitwise coercion. */
export function mulberry32(seed) {
  let t = (typeof seed === 'number' && Number.isFinite(seed) ? seed : 0) >>> 0;
  return function () {
    t = (t + 0x6D2B79F5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Clamp to [lo, hi], with a non-finite value replaced by `fallback`. */
function clampNumber(value, lo, hi, fallback = lo) {
  if (!finiteNumber(value)) return fallback;
  return Math.min(hi, Math.max(lo, value));
}

/** A sine of `period`-second cycles at `time`, with `phase` in radians. A time
 *  so large the angle overflows to Infinity has no meaningful sine, so it reads
 *  as 0 rather than poisoning the result with NaN. */
function wave(time, period, phase = 0) {
  const angle = (time * (Math.PI * 2)) / period + phase;
  return Number.isFinite(angle) ? Math.sin(angle) : 0;
}

/**
 * The deterministic phase offset in radians, in [0, 2π), for the tree at
 * `index`.
 *
 * A treeline all starting at phase 0 leans in lockstep; giving each tree a
 * different offset is what makes a gust pass through it. The offset is drawn
 * from a mulberry32 seeded with `index` mixed into `seed`, so index 3 is the
 * same offset in every session and on every device -- the reason this takes no
 * clock. A junk `index` (NaN, a string, an object, a symbol) folds to 0, and a
 * junk seed folds to {@link CANOPYSWAY_SEED}; neither throws.
 */
export function canopyswayPhase(index, seed = CANOPYSWAY_SEED) {
  const i = finiteNumber(index) ? Math.abs(Math.floor(index)) >>> 0 : 0;
  const base = finiteNumber(seed) ? seed : CANOPYSWAY_SEED;
  // Mixing the index into the seed rather than seeding with it directly keeps
  // neighbouring trees from landing on neighbouring generator states.
  const rng = mulberry32((base ^ Math.imul(i, 0x9e3779b1)) >>> 0);
  return rng() * (Math.PI * 2);
}

/**
 * The canopy's lean in radians about its horizontal downwind axis, in
 * [-{@link CANOPYSWAY_MAX_LEAN}, {@link CANOPYSWAY_MAX_LEAN}].
 *
 * `time` is seconds (non-finite reads as 0); `phase` is the per-tree phase from
 * {@link canopyswayPhase}, used as a continuous angle rather than wrapped, so a
 * small nudge never jumps the motion (non-finite reads as 0); `strength` is the
 * wind strength, clamped to [0, 1] with non-finite reads as 0. At strength 0 the
 * canopy is exactly still.
 *
 * Three signed sines at incommensurate periods are weighted 3:2:1 and divided
 * by their total weight 6, so the sum is in [-1, 1] before it is scaled by the
 * strength and the maximum. The final clamp is belt and braces, but it means no
 * caller can ask for a fold-flat canopy.
 */
export function canopyswayLean(time, phase, strength) {
  const t = finiteNumber(time) ? time : 0;
  const off = finiteNumber(phase) ? phase : 0;
  const amount = clampNumber(strength, 0, 1, 0);
  if (amount === 0) return 0;

  const leanWave = (
    3 * wave(t, CANOPYSWAY_LEAN_PERIOD_A, off) +
    2 * wave(t, CANOPYSWAY_LEAN_PERIOD_B, off * 1.7 + 1.1) +
    1 * wave(t, CANOPYSWAY_LEAN_PERIOD_C, off * 2.3 + 2.2)
  ) / 6;
  return clampNumber(leanWave * amount, -1, 1, 0) * CANOPYSWAY_MAX_LEAN;
}

/**
 * The canopy's twist in radians about the vertical trunk axis, in
 * [-{@link CANOPYSWAY_MAX_TWIST}, {@link CANOPYSWAY_MAX_TWIST}].
 *
 * Its own three incommensurate sines keep the turn from tracking the lean. The
 * same input guards and the same 3:2:1 weighting apply, so still air is exactly
 * still and the result is always finite and inside the bound.
 */
export function canopyswayTwist(time, phase, strength) {
  const t = finiteNumber(time) ? time : 0;
  const off = finiteNumber(phase) ? phase : 0;
  const amount = clampNumber(strength, 0, 1, 0);
  if (amount === 0) return 0;

  const twistWave = (
    3 * wave(t, CANOPYSWAY_TWIST_PERIOD_A, off * 1.3 + 0.6) +
    2 * wave(t, CANOPYSWAY_TWIST_PERIOD_B, off * 1.9 + 1.7) +
    1 * wave(t, CANOPYSWAY_TWIST_PERIOD_C, off * 2.7 + 2.8)
  ) / 6;
  return clampNumber(twistWave * amount, -1, 1, 0) * CANOPYSWAY_MAX_TWIST;
}

/**
 * The unit horizontal axis to rotate a canopy about so that it leans downwind:
 * `cross(up, wind)`, which is horizontal for any horizontal wind. The `y`
 * component is exactly 0, so the crown tips rather than being pressed into the
 * ground. A degenerate direction falls back to +x and therefore
 * {@link CANOPYSWAY_DEFAULT_AXIS}; junk yields the same default rather than a
 * NaN quaternion. Every component is finite.
 */
export function canopyswayAxis(direction) {
  let dx = direction != null && finiteNumber(direction.x) ? direction.x : 1;
  let dz = direction != null && finiteNumber(direction.z) ? direction.z : 0;
  const length = Math.hypot(dx, dz);
  if (!Number.isFinite(length) || length < 1e-9) {
    dx = 1;
    dz = 0;
  } else {
    dx /= length;
    dz /= length;
  }
  // up x (dx, 0, dz) = (0, 1, 0) x (dx, 0, dz) = (dz, 0, -dx)
  return { x: dz, y: 0, z: -dx };
}

/**
 * Whether canopies should animate for a quality tier. Canopy sway is a
 * per-frame loop over a handful of meshes, so it is dropped on `low` like the
 * rest of the per-frame work. Only the exact string `'full'` enables it: an
 * unknown or junk tier returns false, the safe choice for a tier the module
 * has not been taught to budget for.
 */
export function canopyswayEnabled(tier) {
  return tier === 'full';
}
