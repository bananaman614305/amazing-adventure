// A warm pool of lantern light on the market-lane floor, and the slow breath
// that keeps it from looking painted on.
//
// The market lane is dark at night by design: it has no plaza lamps, and its
// bunting lanterns are only lit once someone walks the lamp round. The lantern
// bulbs themselves are emissive spheres, and an emissive sphere casts nothing --
// it glows, but the paving under it stays as black as the paving a metre away.
// The eye reads that as a sticker in the dark. A soft warm disc of light on the
// floor beneath each lantern is the cheapest cue that grounds it: it says the
// bulb is a lamp throwing light down onto a real surface, not a bright dot
// hovering over a void. One translucent quad per lantern costs a draw call and a
// single opacity write, and this module is the pure half -- where the pools sit,
// how big they are and how bright -- so the numbers can be pinned by unit tests
// and reused by any renderer without dragging Three.js into the decision.
//
// The field's strength is the product of three things: how fully the phase reads
// as night (zero by day, a little over half at dusk, full at night), how far the
// night ramp has advanced, and whether the lane has actually been lit tonight.
// The last of those matters because the lane is the one place whose light is a
// reward rather than scenery: the pools must stay dark until someone walks the
// lamp round, then fade up as the night deepens. A pure function that ignored
// `laneLit` would paint warm light on the floor under a bulb that is not
// burning, which is worse than no pool at all.
//
// The pools breathe. A painted disc, bright and still, reads as decoration; a
// flame flickers because the air and the wick are never steady, and the ground
// under a lantern inherits a little of that. Each pool's brightness wanders on a
// slow sum of three sines at unrelated periods, so it never settles into an
// obvious loop, and each pool carries its own fixed phase offset -- seeded from
// where the lamp stands, not from its place in the caller's list -- so the three
// lanterns breathe independently instead of pulsing as one sheet. That
// independence is the whole point: three pools rising and falling together would
// read as a single global effect, which is exactly the diorama look a still disc
// already had.
//
// The shimmer is a bounded multiplier, not a brightness. It can only dim a pool,
// by at most LANTERN_POOL_SHIMMER_DEPTH of its strength, and never brighten it
// past the strength the field was given; a pool at full strength therefore never
// out-shines its own authored opacity, and a pool at zero stays dark through the
// whole wave. That bound is what keeps a slow flicker from turning into a strobe
// on a slow frame, and a non-finite time is treated as neutral (a multiplier of
// exactly 1) rather than as a NaN that would poison the material, so an
// uninitialised clock can only ever leave the pools at their steady brightness.
//
// Two placement rules are worth the words. The pool's size follows the lantern's
// drop: a bulb hung higher throws a wider, softer pool, so a caller may pass the
// height of the body above the floor and the radius is derived from it, then
// scaled by a small seeded factor so no two pools are exactly the same size and
// clamped into [MIN_RADIUS, MAX_RADIUS] so a bad anchor cannot ask for a
// floodlight. And the pool's centre wanders a little while its disc spins,
// because a pool exactly concentric under its bulb reads as a halo painted on
// the paving; the wander is seeded from the anchor's own rounded coordinates, so
// inserting a lantern does not reshuffle the pools already placed.
//
// Everything here is seeded (mulberry32, copied rather than imported so the
// module stands alone) and pure: no Three.js, no DOM, no clock, no Math.random.
// Two identical calls produce bit-identical descriptors, which is what lets a
// saved lane match a fresh boot and lets the field be pinned by unit tests.
// Every export is total -- it guards junk input, and no call can produce NaN or
// Infinity.

/** Seed for the pool generator. Fixed so every run lights the same lane. */
export const LANTERN_POOL_SEED = 0x2b94d7;

/** Hard ceiling on pools per call. The lane has three lanterns, but the field
 *  is capped so a runaway anchor list cannot turn the floor into a wash of
 *  translucent quads on a fill-rate-bound host. */
export const LANTERN_POOL_MAX_COUNT = 8;

/** Smallest pool half-extent in metres. Below this a pool is lost under the
 *  lantern's own footprint and buys nothing. */
export const LANTERN_POOL_MIN_RADIUS = 0.85;

/** Largest pool half-extent in metres. A pool wider than this stops reading as
 *  light from one lantern and starts to read as a floodlit patch of lane. */
export const LANTERN_POOL_MAX_RADIUS = 2.2;

/** Hard cap on any single pool's opacity. The pools are additive-ish warm quads
 *  over dark paving; past this they stop reading as light and start to read as a
 *  bright hole in the floor. */
export const LANTERN_POOL_MAX_OPACITY = 0.7;

/** Floor used when a pool is lit, the lower end of the seeded opacity draw. A
 *  pool near this reads as a faint, wide spill; one near the cap reads as a
 *  bright core under the bulb. */
export const LANTERN_POOL_MIN_OPACITY = 0.34;

/** How far, as a fraction of a pool's radius, its centre may wander from the
 *  anchor. A fifth of the radius breaks the painted-halo look while keeping the
 *  pool under its lantern. */
export const LANTERN_POOL_JITTER = 0.22;

/** Seconds per cycle of the first shimmer wave: the readable breath. */
export const LANTERN_POOL_PERIOD_A = 5.3;

/** Seconds per cycle of the second shimmer wave: the slower wander that keeps
 *  the first from looking metronomic. */
export const LANTERN_POOL_PERIOD_B = 8.7;

/** Seconds per cycle of the third shimmer wave: the longest drift, so the sum
 *  never visibly repeats on a human timescale. */
export const LANTERN_POOL_PERIOD_C = 13.1;

/** The shimmer dips a pool by at most this fraction of its strength. Small on
 *  purpose: a flame breathes, it does not blink. */
export const LANTERN_POOL_SHIMMER_DEPTH = 0.18;

/** Per-phase multiplier on the whole field. By day the pools are exactly zero
 *  (a lantern in daylight casts no visible pool); dusk is a little over half,
 *  and night carries the full 1. The `day` value is also the fallback for an
 *  unknown phase id, so a phase this module has not learned yet cannot flare the
 *  pools up by accident. Frozen so a caller cannot mutate the table. */
export const LANTERN_POOL_PHASE_AMOUNT = Object.freeze({ day: 0, dusk: 0.55, night: 1 });

/** Height of a pool above the pavement under it, in metres. A pool is a
 *  translucent, depthWrite:false quad, so it must sit a little above the stone
 *  to beat z-fighting at grazing angles; 4 mm clears the paving without reading
 *  as a raised disc. This is a LIFT above the surface, not an absolute world
 *  height. */
export const LANTERN_POOL_DECAL_LIFT = 0.004;

/** The three shimmer weights. Summed they make the normalising total, so the
 *  raw wave stays inside [-1, 1] however the phases line up. */
const SHIMMER_WEIGHT_A = 0.5;
const SHIMMER_WEIGHT_B = 0.3;
const SHIMMER_WEIGHT_C = 0.2;
const SHIMMER_WEIGHT_TOTAL = SHIMMER_WEIGHT_A + SHIMMER_WEIGHT_B + SHIMMER_WEIGHT_C;

/** A small deterministic PRNG (mulberry32). Copied from the other pure modules
 *  rather than imported, so `lanternpool.js` stays independent of them. */
function mulberry32(seed) {
  let t = seed >>> 0;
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

/** Smoothstep, clamped to [0, 1]. Used so the shimmer's raw wave eases in and
 *  out of its dips instead of sawing linearly. A non-finite input reads as 0 so
 *  the helper itself stays total. */
function smoothstep(u) {
  if (!finiteNumber(u)) return 0;
  const x = Math.min(1, Math.max(0, u));
  return x * x * (3 - 2 * x);
}

/** A sine of `period`-second cycles at `time`, with `phase` in radians. A time
 *  so large the angle overflows to Infinity has no meaningful sine, so it reads
 *  as 0 rather than poisoning the result with NaN. */
function wave(time, period, phase = 0) {
  const angle = (time * (Math.PI * 2)) / period + phase;
  return Number.isFinite(angle) ? Math.sin(angle) : 0;
}

// Same mixing shape as the lightspill and roomglow positional hashes: quantise
// each coordinate to a thousandth so sub-millimetre float noise cannot flip a
// pool's draws, then fold the two integers into one 32-bit value with a
// different odd multiplier per axis. Kept local so this module stands alone.
function anchorSeed(anchor) {
  const qx = Math.round(anchor.x * 1000) | 0;
  const qz = Math.round(anchor.z * 1000) | 0;
  let h = (LANTERN_POOL_SEED ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (qx >>> 0), 0x85ebca6b) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h ^ (qz >>> 0), 0xc2b2ae35) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h;
}

/** A usable lamp needs finite x and z. An optional height or radius, if
 *  supplied, must be finite -- a non-finite one makes the lamp junk and it is
 *  dropped, rather than quietly falling back to a default size. A finite
 *  negative height or radius is not junk: it simply fails the non-negative test
 *  in the radius rule and the neutral fallback applies. */
function usableLamp(lamp) {
  if (lamp == null || typeof lamp !== 'object' || Array.isArray(lamp)) return null;
  if (!finiteNumber(lamp.x) || !finiteNumber(lamp.z)) return null;
  if (lamp.height != null && !finiteNumber(lamp.height)) return null;
  if (lamp.radius != null && !finiteNumber(lamp.radius)) return null;
  return {
    x: lamp.x,
    z: lamp.z,
    height: finiteNumber(lamp.height) ? lamp.height : null,
    radius: finiteNumber(lamp.radius) ? lamp.radius : null
  };
}

/**
 * The per-phase amount of the pool field, in [0, 1]. Unknown phase, or a
 * non-string, falls back to the `day` value (0), so a phase id this module has
 * not learned yet can never glow the lane by accident. Never throws.
 */
export function lanternPoolAmount(phaseId) {
  if (typeof phaseId !== 'string') return 0;
  return Object.prototype.hasOwnProperty.call(LANTERN_POOL_PHASE_AMOUNT, phaseId)
    ? LANTERN_POOL_PHASE_AMOUNT[phaseId]
    : LANTERN_POOL_PHASE_AMOUNT.day;
}

/** Whether the pool field runs at this quality tier. The low tier drops the
 *  translucent ground pass, consistent with the quality-tier convention; a junk
 *  tier reads as the full tier so an unknown tier never silently removes the
 *  light. */
export function lanternPoolEnabled(tier) {
  return tier !== 'low';
}

/**
 * The overall strength of the pool field, in [0, 1].
 *
 * It is the phase amount times the night ramp times whether the lane is lit.
 * `night` defaults to 1 and clamps into [0, 1]; a non-finite night (NaN,
 * Infinity, a non-number) reads as 0, so a caller that cannot say how dark it is
 * gets no pools rather than an arbitrary brightness. `laneLit` is
 * Boolean-coerced, so a dark lane is exactly zero. Never NaN.
 */
export function lanternPoolStrength(phaseId, night = 1, laneLit = true) {
  const amount = lanternPoolAmount(phaseId);
  const n = clampNumber(night, 0, 1, 0);
  const lit = laneLit ? 1 : 0;
  const value = amount * n * lit;
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * The shimmer multiplier for one pool at `time`, in
 * [1 - LANTERN_POOL_SHIMMER_DEPTH, 1].
 *
 * Three sines at the incommensurate periods A, B and C are weighted 0.5, 0.3 and
 * 0.2 and divided by the weight total, so the raw sum stays inside [-1, 1] no
 * matter how the waves line up. That sum is mapped to [0, 1] and eased with
 * smoothstep, then used to dim the pool: `1 - mix * DEPTH`. The result is a
 * multiplier rather than an absolute brightness so it composes with whatever
 * strength the field carries -- the shimmer can only ever scale the light down,
 * never invent it, and a pool at zero strength stays dark through the wave.
 *
 * `phase` (radians) is added to every wave, so each pool with its own seeded
 * phase breathes out of step with the others; a non-finite phase reads as 0. A
 * non-finite time returns exactly 1 (neutral, no dimming) so a missing clock
 * leaves the pools at their steady brightness rather than blanking them. Never
 * NaN, never outside the stated bounds.
 */
export function lanternPoolShimmer(time, phase = 0) {
  if (!finiteNumber(time)) return 1;
  const p = finiteNumber(phase) ? phase : 0;
  const raw = (
    SHIMMER_WEIGHT_A * wave(time, LANTERN_POOL_PERIOD_A, p) +
    SHIMMER_WEIGHT_B * wave(time, LANTERN_POOL_PERIOD_B, p) +
    SHIMMER_WEIGHT_C * wave(time, LANTERN_POOL_PERIOD_C, p)
  ) / SHIMMER_WEIGHT_TOTAL;
  const mix = smoothstep((raw + 1) / 2);
  const value = 1 - mix * LANTERN_POOL_SHIMMER_DEPTH;
  // The clamp is belt and braces: the weights already bound `mix`, but a
  // future tweak to a weight must not be able to push the multiplier out of its
  // documented range.
  return Math.min(1, Math.max(1 - LANTERN_POOL_SHIMMER_DEPTH, value));
}

/**
 * The pool descriptors for a list of lanterns.
 *
 * Each entry in `lamps` is `{ x, z }` plus an optional numeric `height` (metres
 * of drop from the lantern body to the floor) or optional numeric `radius`
 * (metres). The call returns one frozen descriptor per usable lamp, in the
 * caller's order, each shaped `{ x, z, radius, opacity, yaw, phase }`:
 *   - `x` and `z` are the pool centre, jittered from the anchor by up to
 *     LANTERN_POOL_JITTER of the pool's radius;
 *   - `radius` is the pool's half-extent, derived from the anchor's radius or
 *     height and clamped into [LANTERN_POOL_MIN_RADIUS,
 *     LANTERN_POOL_MAX_RADIUS];
 *   - `opacity` is this pool's own strength in [LANTERN_POOL_MIN_OPACITY,
 *     LANTERN_POOL_MAX_OPACITY], to be multiplied by lanternPoolStrength();
 *   - `yaw` is a seeded spin angle in [0, 2*PI), applied by the world;
 *   - `phase` is a seeded shimmer offset in [0, 2*PI), fed to
 *     lanternPoolShimmer() so the pools breathe independently.
 *
 * The radius rule is: an explicit finite, non-negative radius wins; otherwise a
 * finite, non-negative height is turned into MIN_RADIUS + height * 0.18, so a
 * higher bulb throws a wider pool; otherwise a neutral 1.4 m. Whatever the base,
 * it is multiplied by a seeded factor in [0.92, 1.08] and clamped, so no two
 * pools are identical and a junk anchor cannot ask for a floodlight.
 *
 * Junk lamps (null, non-object, arrays, non-finite x or z, non-finite height or
 * radius) are dropped rather than throwing, and at most
 * LANTERN_POOL_MAX_COUNT pools are returned. A non-array argument returns an
 * empty list. The call never throws and never yields NaN or Infinity, and
 * identical lamps yield bit-identical descriptors.
 */
export function lanternPools(lamps) {
  const out = [];
  if (!Array.isArray(lamps)) return out;
  for (let i = 0; i < lamps.length; i += 1) {
    if (out.length >= LANTERN_POOL_MAX_COUNT) break;
    const lamp = usableLamp(lamps[i]);
    if (lamp == null) continue;
    const rng = mulberry32(anchorSeed(lamp));
    // Base radius: explicit radius, else the drop-derived rule, else neutral.
    let baseRadius;
    if (lamp.radius != null && lamp.radius >= 0) {
      baseRadius = lamp.radius;
    } else if (lamp.height != null && lamp.height >= 0) {
      baseRadius = LANTERN_POOL_MIN_RADIUS + lamp.height * 0.18;
    } else {
      baseRadius = 1.4;
    }
    // Guard against a non-finite base slipping through (e.g. a huge finite
    // height); the clamp below would not save a NaN.
    if (!Number.isFinite(baseRadius) || baseRadius < 0) baseRadius = 1.4;
    const scale = 0.92 + rng() * 0.16;
    const radius = Math.min(
      LANTERN_POOL_MAX_RADIUS,
      Math.max(LANTERN_POOL_MIN_RADIUS, baseRadius * scale)
    );
    // The centre wanders by a fraction of the final radius, so a big pool
    // wanders proportionally more and never drifts out from under its bulb.
    const jx = (rng() * 2 - 1) * LANTERN_POOL_JITTER * radius;
    const jz = (rng() * 2 - 1) * LANTERN_POOL_JITTER * radius;
    const opacity = LANTERN_POOL_MIN_OPACITY
      + rng() * (LANTERN_POOL_MAX_OPACITY - LANTERN_POOL_MIN_OPACITY);
    const yaw = rng() * Math.PI * 2;
    const phase = rng() * Math.PI * 2;
    const pool = {
      x: lamp.x + jx,
      z: lamp.z + jz,
      radius,
      opacity,
      yaw,
      phase
    };
    // Final totality pass: every field finite and inside its range before the
    // descriptor is frozen, so a caller can rely on it without re-checking.
    if (!Number.isFinite(pool.x)) pool.x = 0;
    if (!Number.isFinite(pool.z)) pool.z = 0;
    if (!Number.isFinite(pool.radius)) pool.radius = LANTERN_POOL_MIN_RADIUS;
    if (!Number.isFinite(pool.opacity)) pool.opacity = LANTERN_POOL_MIN_OPACITY;
    if (!Number.isFinite(pool.yaw)) pool.yaw = 0;
    if (!Number.isFinite(pool.phase)) pool.phase = 0;
    pool.radius = Math.min(
      LANTERN_POOL_MAX_RADIUS,
      Math.max(LANTERN_POOL_MIN_RADIUS, pool.radius)
    );
    pool.opacity = Math.min(
      LANTERN_POOL_MAX_OPACITY,
      Math.max(LANTERN_POOL_MIN_OPACITY, pool.opacity)
    );
    pool.yaw = ((pool.yaw % (Math.PI * 2)) + (Math.PI * 2)) % (Math.PI * 2);
    pool.phase = ((pool.phase % (Math.PI * 2)) + (Math.PI * 2)) % (Math.PI * 2);
    out.push(Object.freeze(pool));
  }
  return out;
}

/**
 * The final opacity of one pool at a moment, in [0, LANTERN_POOL_MAX_OPACITY].
 *
 * It is the pool's own opacity, times the field strength, times the pool's
 * shimmer:
 *
 *     clamp(pool.opacity, 0, MAX) * clamp(strength, 0, 1)
 *       * lanternPoolShimmer(time, pool.phase)
 *
 * then clamped into [0, MAX] once more. A junk strength reads as 0 (no strength,
 * no light); a junk pool, or a pool whose `opacity` or `phase` is not finite,
 * reads as 0 rather than throwing or emitting NaN. A non-finite `time` is
 * neutral through the shimmer, so it leaves the pool at its steady opacity.
 * Never NaN.
 */
export function lanternPoolLit(pool, strength, time) {
  if (pool == null || typeof pool !== 'object' || Array.isArray(pool)) return 0;
  if (!finiteNumber(pool.opacity) || !finiteNumber(pool.phase)) return 0;
  const opacity = clampNumber(pool.opacity, 0, LANTERN_POOL_MAX_OPACITY, 0);
  const s = clampNumber(strength, 0, 1, 0);
  const shimmer = lanternPoolShimmer(time, pool.phase);
  const value = opacity * s * shimmer;
  if (!Number.isFinite(value)) return 0;
  return Math.min(LANTERN_POOL_MAX_OPACITY, Math.max(0, value));
}
