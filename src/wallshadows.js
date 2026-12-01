// Soft ground shadows along the five perimeter wall runs, decided without a
// GPU.
//
// The plaza's five stone wall boxes stand 3.2 m tall and, like every box the
// world builds, cast no shadow of their own: addBox defaults castShadow to
// false. Giving the walls a real shadow map is not a price this host pays, and
// a real map would only fix the wall's base down to its own texel size: the
// sun's map is 2048 texels across a world this wide, and it already gives up
// at the feet of the props. A wall's base is the longest and most visible seam
// of all -- the stone meets the grass with a hard, bright line, and the eye
// reads the wall as painted on rather than standing there. So the walls get
// the same fix the props got: a soft dark band of ground decals laid along
// the wall foot, one instanced draw call of flat translucent quads, no lights,
// no extra passes.
//
// Three choices are worth the words.
//
// 1. The module carries its own copy of the run data. The five runs are
//    authored here, not imported from walltrim.js (whose `wallRuns()` carries
//    the same five), for the same reason walltrim.js carries its own rather
//    than importing the map: this module stands alone, and the unit tests pin
//    the two copies to each other against NORTH_WALL_SEGMENTS and WORLD_SIZE,
//    so a drift in the world is caught there rather than silently absorbed
//    here.
//
// 2. The band sits on the courtyard-side grass, not the outer face. A tall
//    wall's shadow falls where the sun shines: on the inner grass the plaza
//    actually plays on, seen by the player who stands there. The outer face
//    fronts the ground beyond the plaza, where the terrain already falls away
//    from the wall and a smudge would read as paint. And because the band is
//    a wall-base smudge rather than a prop foot, it stays tight to the wall:
//    centres sit half a metre inside the inner face, jittered courtyardward by
//    less than four tenths of a metre more.
//
// 3. One slot every three quarters of a metre, seeded per run. A 34 m side
//    carries forty-four decals, tight enough that the band reads as one
//    continuous smudge and loose enough that the single instanced draw call
//    stays cheap. The seed derives from the run's id, so renaming a run
//    reshuffles its smudges rather than borrowing a neighbour's, and the draw
//    order inside a slot is fixed, which is what keeps the stream stable when
//    the constants change.
//
// The gate keeps its dignity. The two north runs stop at the gate piers' far
// edges -- the piers are 0.7 m boxes centred at GATE.minX - 0.35 and
// GATE.maxX + 0.35 -- and slot centres are inset a further half decal-width,
// so no decal can overlap a pier or crowd the lane mouth, and the opening
// itself stays empty the way the pilaster band does.
//
// Everything here is seeded (mulberry32, copied rather than imported so the
// module stands alone) and pure: no Three.js, no DOM, no clock, no Math.random.
// Two identical calls produce bit-identical bands, which is what lets the unit
// suite pin the field. Every export is total -- junk input is skipped or
// replaced with the authored default, and no call can produce NaN or Infinity.

/** Seed for the wall-shadow generator. Fixed so every run lays the same band. */
export const WALL_SHADOW_SEED = 0x5a9b31;

/** Distance in metres between neighbouring slot centres along a run. Tight
 *  enough that the band reads as one smudge rather than a dashed line; loose
 *  enough that a 34 m side carries forty-four decals and one instanced draw
 *  call stays cheap. */
export const WALL_SHADOW_STEP = 0.75;

/** Smallest decal length along the run, in metres. Below this a smudge is lost
 *  in the grass and buys nothing; at this size it still reads as the wall's
 *  own shadow pool. */
export const WALL_SHADOW_MIN_WIDTH = 0.7;

/** Largest decal length along the run, in metres. A smudge this long still
 *  reads as a soft pool; anything longer starts to look like a stain on the
 *  grass rather than a shadow under the wall. */
export const WALL_SHADOW_MAX_WIDTH = 1.2;

/** Smallest short-axis factor. A decal squashed to four tenths of its length
 *  still reads as a shadow pool; anything flatter is a painted stripe. */
export const WALL_SHADOW_MIN_SQUASH = 0.4;

/** Largest short-axis factor. At 1 the decal is a square: light straight
 *  overhead, a high sun. */
export const WALL_SHADOW_MAX_SQUASH = 1.0;

/** Smallest per-decal opacity, before the phase multiplier. This is one
 *  smudge's own strength relative to the others, as for the contact shadows. */
export const WALL_SHADOW_MIN_OPACITY = 0.4;

/** Largest per-decal opacity, before the phase multiplier. */
export const WALL_SHADOW_MAX_OPACITY = 0.7;

/** Per-phase strength of the band, multiplied by each decal's own opacity.
 *  Stronger than a prop foot (see SHADOW_PHASE_OPACITY in contactshadows.js)
 *  because the wall is tall and its shadow is long; weaker at night for the
 *  same reason as the contact shadows -- the moon's key is soft, and a hard
 *  band would read as a hole in the grass. The night value is not zero: the
 *  lamps still light the wall's foot. */
export const WALL_SHADOW_PHASE_OPACITY = Object.freeze({ day: 0.55, dusk: 0.35, night: 0.18 });

/** How far inside the wall's inner face the band's centres sit, in metres.
 *  The wall is 1 m thick and centred on the ±17 lines, so its inner face
 *  stands half a thickness (0.5 m) inside the wall line; the band starts right
 *  at it. */
export const WALL_SHADOW_INNER_OFFSET = 0.5;

/** How far, in metres, a centre may wander further courtyardward from the
 *  inner offset. Absolute rather than a fraction of the decal's width: the
 *  smudge is tight to the wall by design, and a fraction would wander further
 *  on the long decals than on the short ones. */
export const WALL_SHADOW_JITTER = 0.35;

/** Half the world's 34 m square: the wall lines sit at ±HALF. Copied rather
 *  than imported, and pinned by the tests against `terrain.js`. */
const HALF = 17;

/** The gate opening's span on the north wall, from areas.js's GATE. Authored
 *  here (see the header) and pinned by the tests, so the pier skip can never
 *  drift into the lane mouth. */
const GATE_MIN_X = 8;
const GATE_MAX_X = 11;

/** The gate piers' width, from the world's piers: 0.7 m boxes centred half a
 *  pier-width either side of the opening, so each pier's far edge (the edge
 *  away from the wall line) sits a full pier-width from the opening face. */
const PIER_WIDTH = 0.7;

/** Largest run the module will shade, in metres. The longest real run is the
 *  34 m side, so this bounds the work without truncating any wall; a typo
 *  cannot ask for a band along a kilometre. */
const MAX_RUN_LENGTH = 200;

/** The five runs. `axis` is the direction the wall runs, `from`/`to` the
 *  extent along it, `fixed` the coordinate on the other axis. The two north
 *  segments are flagged `gateAdjacent` so the slot band stops at the piers
 *  instead of overlapping them. Authored here rather than imported from
 *  walltrim.js so this module stands alone; the unit tests pin the two copies
 *  to each other. */
const WALL_SHADOW_RUNS = Object.freeze([
  { id: 'south', axis: 'x', from: -HALF, to: HALF, fixed: HALF, side: 'south', gateAdjacent: false },
  { id: 'east', axis: 'z', from: -HALF, to: HALF, fixed: HALF, side: 'east', gateAdjacent: false },
  { id: 'west', axis: 'z', from: -HALF, to: HALF, fixed: -HALF, side: 'west', gateAdjacent: false },
  { id: 'north-left', axis: 'x', from: -HALF, to: GATE_MIN_X, fixed: -HALF, side: 'north', gateAdjacent: true },
  { id: 'north-right', axis: 'x', from: GATE_MAX_X, to: HALF, fixed: -HALF, side: 'north', gateAdjacent: true }
]);

/** A small deterministic PRNG (mulberry32). Copied from the other pure modules
 *  rather than imported, so `wallshadows.js` stays independent of them. */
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

/** A usable run, or null. The extent must be finite, non-negative and ordered
 *  into from <= to; a zero-length run cannot carry a band. An array is junk
 *  too: it has the wrong shape and reading `.from` off one would silently pick
 *  up `Array.isArray` members. `gateAdjacent` survives the normalisation so a
 *  run handed back from `wallShadowRuns()` keeps its gate flag. */
function usableRun(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (raw.axis !== 'x' && raw.axis !== 'z') return null;
  if (!finiteNumber(raw.from) || !finiteNumber(raw.fixed) || !finiteNumber(raw.to)) return null;
  const from = Math.min(raw.from, raw.to);
  const to = Math.max(raw.from, raw.to);
  if (to - from <= 0) return null;
  if (to - from > MAX_RUN_LENGTH) return null;
  return {
    id: String(raw.id),
    axis: raw.axis,
    from,
    to,
    fixed: raw.fixed,
    side: raw.side,
    gateAdjacent: Boolean(raw.gateAdjacent)
  };
}

/** The gate span handed in by the caller, or the authored one. areas.js's
 *  `GATE` is `{ x, z, minX, maxX, width, range }`; only minX/maxX matter here.
 *  Junk reads as "no gate handed in" and the authored span takes over, so a
 *  caller that knows nothing about the gate still gets a correct band. */
function gateSpan(gateGate) {
  if (gateGate !== null && typeof gateGate === 'object' && !Array.isArray(gateGate)) {
    const minX = gateGate.minX;
    const maxX = gateGate.maxX;
    if (finiteNumber(minX) && finiteNumber(maxX) && minX < maxX) {
      return [minX, maxX];
    }
  }
  return [GATE_MIN_X, GATE_MAX_X];
}

/** The slot band this run offers, in run-axis coordinates: [bandMin, bandMax].
 *  A gate-adjacent run stops at the pier's far edge (the edge away from the
 *  wall line, a full pier-width from the opening face), so no decal can
 *  overlap a pier or the lane mouth and nothing is placed in the opening
 *  itself; the caller insets centres by half the maximum width, so every
 *  decal fits the band with room to spare. A run whose band does not reach the
 *  gate offers its full extent. */
function slotBand(run, gateMinX, gateMaxX) {
  if (!run.gateAdjacent) return [run.from, run.to];
  if (run.to <= gateMinX) return [run.from, gateMinX - PIER_WIDTH];
  if (run.from >= gateMaxX) return [gateMaxX + PIER_WIDTH, run.to];
  return [run.from, run.to];
}

/** The per-run seed: the field seed folded with a hash of the run's id, so a
 *  renamed run cannot silently reshuffle its smudges and two runs never draw
 *  from one stream. */
function runSeed(id) {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return (WALL_SHADOW_SEED ^ Math.imul(hash, 0x9e3779b1)) >>> 0;
}

/**
 * The five wall runs as data.
 *
 * Each run is `{ id, axis: 'x'|'z', from, to, fixed, side, gateAdjacent }`,
 * with `from`/`to` the extent along the axis and `fixed` the coordinate on
 * the other axis. The three full sides and the two north segments beside the
 * gate make the five runs the wall actually consists of. The array is a fresh
 * copy on every call, so a caller that mutates it cannot corrupt the module's
 * view of the wall.
 *
 * The call never throws and every run carries finite, sane numbers.
 */
export function wallShadowRuns() {
  return WALL_SHADOW_RUNS.map((run) => ({ ...run }));
}

/**
 * The wall-foot decal descriptors for a list of wall runs.
 *
 * `runs` is an array of `{ id, axis: 'x'|'z', from, to, fixed, side,
 * gateAdjacent }` as returned by `wallShadowRuns()`; a non-array, or junk
 * entries, are skipped rather than throwing. `gateGate` is the caller's gate
 * descriptor (areas.js's `GATE`, read for its finite `minX < maxX`); a junk
 * second argument falls back to the authored span x 8..11, so the band is
 * correct whether or not the caller knows about the gate.
 *
 * The call returns one descriptor per slot, in run order, each shaped
 * `{ x, z, width, squash, opacity, run }`:
 *   - `x` and `z` are the decal centre, on the grass inside the wall's inner
 *     face, stepped WALL_SHADOW_STEP per slot and jittered courtyardward from
 *     the inner face by up to WALL_SHADOW_JITTER;
 *   - `width` is the decal's length along the run, in
 *     [WALL_SHADOW_MIN_WIDTH, WALL_SHADOW_MAX_WIDTH];
 *   - `squash` is the short-axis factor in [WALL_SHADOW_MIN_SQUASH,
 *     WALL_SHADOW_MAX_SQUASH], applied across the shadow direction by the
 *     world (the axis perpendicular to the away-from-sun length axis);
 *   - `opacity` is the decal's own strength in [WALL_SHADOW_MIN_OPACITY,
 *     WALL_SHADOW_MAX_OPACITY], to be multiplied by `wallShadowOpacity(phase)`;
 *   - `run` is the run id.
 *
 * Slot centres are inset half a maximum width from both band ends, so a decal
 * at full length never reaches a corner or a pier. The call never throws and
 * never yields NaN or Infinity, and identical calls yield bit-identical
 * descriptors.
 */
export function wallShadowDecals(runs, gateGate) {
  const out = [];
  if (!Array.isArray(runs)) return out;
  const [gateMinX, gateMaxX] = gateSpan(gateGate);
  const halfWidth = WALL_SHADOW_MAX_WIDTH / 2;
  for (let i = 0; i < runs.length; i += 1) {
    const run = usableRun(runs[i]);
    if (run === null) continue;
    const rng = mulberry32(runSeed(run.id));
    const [bandMin, bandMax] = slotBand(run, gateMinX, gateMaxX);
    const start = bandMin + halfWidth;
    const end = bandMax - halfWidth;
    if (!(end >= start)) continue;
    for (let k = 0; k <= 10000; k += 1) {
      const cursor = start + k * WALL_SHADOW_STEP;
      if (cursor > end) break;
      // The draw order is fixed: courtyardward offset, then width, squash and
      // opacity. A fixed order is what makes the stream stable when the
      // constants change.
      const offset = WALL_SHADOW_INNER_OFFSET + rng() * WALL_SHADOW_JITTER;
      const across = run.fixed >= 0 ? run.fixed - offset : run.fixed + offset;
      const width = WALL_SHADOW_MIN_WIDTH + rng() * (WALL_SHADOW_MAX_WIDTH - WALL_SHADOW_MIN_WIDTH);
      const squash = WALL_SHADOW_MIN_SQUASH + rng() * (WALL_SHADOW_MAX_SQUASH - WALL_SHADOW_MIN_SQUASH);
      const opacity = WALL_SHADOW_MIN_OPACITY + rng() * (WALL_SHADOW_MAX_OPACITY - WALL_SHADOW_MIN_OPACITY);
      out.push(run.axis === 'x'
        ? { x: cursor, z: across, width, squash, opacity, run: run.id }
        : { x: across, z: cursor, width, squash, opacity, run: run.id });
    }
  }
  return out;
}

/**
 * The per-phase opacity multiplier for the wall-shadow band. Unknown phase, or
 *  a non-string, falls back to the `day` value for the same reason the moss
 *  does: a band that vanished on a phase id the code has not learned yet would
 *  be a worse failure than one that stays at daylight strength.
 */
export function wallShadowOpacity(phaseId) {
  if (typeof phaseId !== 'string') return WALL_SHADOW_PHASE_OPACITY.day;
  return Object.prototype.hasOwnProperty.call(WALL_SHADOW_PHASE_OPACITY, phaseId)
    ? WALL_SHADOW_PHASE_OPACITY[phaseId]
    : WALL_SHADOW_PHASE_OPACITY.day;
}

/**
 * Whether the wall-shadow band runs at this quality tier.
 *
 * The low tier already switches the sun's shadow map off entirely (see
 * `world.js`), so the seam these decals hide is not there to hide: without a
 * shadow map the walls have no cast shadow at all, and a dark band along
 * their feet would be the only shadow in the scene -- obvious, and wrong. The
 * band is therefore dropped on low, consistent with the quality-tier
 * convention. Junk reads as the full tier, so an unexpected tier never
 * silently removes the band.
 */
export function wallShadowsEnabled(tier) {
  return tier !== 'low';
}

/**
 * The yaw, in radians, the world spins a wall-shadow decal by for a given sun
 * position, so the decal's length axis points AWAY from the sun and the shadow
 * falls opposite the light.
 *
 * The sun is authored as a plain [x, y, z] triple (see PHASE_LOOKS in
 * world.js). While it is above the horizon (y > 0) the shadow direction is the
 * sun's horizontal projection reversed: atan2(sunX, sunZ) + PI. When the sun
 * is on or below the horizon, or the input is junk, the world falls back to
 * the seeded placeholder yaw it used before this function existed,
 * `(decal.x * 0.7 + decal.z * 1.3) % (2*PI)`, so night decals stay stable and a
 * bad phase never breaks the frame. The result is always normalised into
 * [0, 2*PI).
 *
 * The decal position feeds only the fallback, so a phase with a real sun aims
 * every decal the same way (which is what makes the band read as one shadow
 * direction) while a sunless phase keeps the old per-decal variety.
 */
export const WALL_SHADOW_SUN_HORIZON = 0;

export function wallShadowYaw(sunPosition, decalX, decalZ) {
  const placeholder = () => {
    const x = Number.isFinite(decalX) ? decalX : 0;
    const z = Number.isFinite(decalZ) ? decalZ : 0;
    const raw = (x * 0.7 + z * 1.3) % (Math.PI * 2);
    const norm = raw < 0 ? raw + Math.PI * 2 : raw;
    return Number.isFinite(norm) ? norm : 0;
  };
  if (!Array.isArray(sunPosition) || sunPosition.length < 3) return placeholder();
  const [sx, sy, sz] = sunPosition;
  if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(sz)) return placeholder();
  if (sy <= WALL_SHADOW_SUN_HORIZON) return placeholder();
  const yaw = Math.atan2(sx, sz) + Math.PI;
  const norm = ((yaw % (Math.PI * 2)) + (Math.PI * 2)) % (Math.PI * 2);
  return Number.isFinite(norm) ? norm : 0;
}
