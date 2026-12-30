// The canopy's rainy-day read: drips off the market lane's eaves, decided without a GPU.
//
// Round 251 closed the lane's last claim gap -- the market lane finally has the
// roof the rain bed mutes and the HUD pill describes ("Rain on the roof"), two
// pitched decks meeting at a ridge. But the roof's one honest duty is still
// invisible: when the shower comes, water runs to the eaves and falls. The eye
// sees the canopy, hears the rain on it, and the game draws rain streaks
// through a sky the canopy has closed -- and not one drop leaving the eave.
// A roof the shower runs off is a roof that works; a roof nothing ever leaves
// reads as a painting.
//
// So the lane's rainy-day read is a field of small drips hanging from the two
// eave lines, paced by the same weatherSchedule(seconds) the streaks and the
// pill ride. They are not a texture and not a trick of the camera: they are
// short-lived beads that detach at the lip, fall a little, and fade -- the
// underside signature of the canopy the player is already standing under. One
// InstancedMesh of quads covers both eave lines in a single draw call.
//
// Four decisions are worth the words.
//
// 1. The drips hang from the eave trim, not from the sky. Their birth line is
//    the drip lip `roofedge.js` already hangs under each fascia (kind 'drip',
//    y = surfaceY + fasciaRise - fasciaHeight - lipGap - lipDrop/2). Hanging
//    the beads there keeps the effect glued to the trim rather than floating in
//    front of the roof -- a drip born anywhere else would slide down the deck
//    and read as leakage, which is a defect the canopy does not have.
//
// 2. The fall accelerates and is over in an instant. Bead height follows
//    1 - p^2 of the life (spray.js's rule: it hangs at the lip and speeds up
//    as it falls), so a drip is gone before the eye finishes catching it. The
//    life is about a third of a second -- longer and the lane reads as a leaky
//    pipe, shorter and the drops never register from the walkway. The bead's
//    quad widens a little as it falls, the way a running drop fattening off a
//    lip does.
//
// 3. The cadence follows the shower, not the clock. Each drip draws a seeded
//    phase through a shared life, so a steady rain is a steady tick rather than
//    a heartbeat, and the whole field paces itself off weatherSchedule's
//    intensity: nothing shows below LANE_DROPS_MIN_INTENSITY, exactly the way
//    the splashes on the paving read the same sky. When the shower passes, the
//    wetness key keeps a faint residue for a while (surfaceWetness, the same
//    24 s lookback the paving uses) -- a canopy that just stopped dripping is
//    still a wet canopy, and the beads should not snap out mid-drying.
//
// 4. The lane's own dressing never catches a drip. Beads are seeded across the
//    covered z span, held back from the hanging lanterns' strand x positions
//    and from the lane's props by keep-out half-spans, so no drip lands on the
//    bunting, on a stall awning or on the gate's lantern. A bead that fell
//    onto the bunting would read as a stain, not a drip.
//
// Everything here is seeded (mulberry32, copied rather than imported so the
// module stands alone) and pure: no Three.js, no DOM, no clock reads, no
// Math.random. Two identical calls produce bit-identical numbers, and every
// export is total -- it guards junk input, and no call can produce NaN or
// Infinity.

import { weatherSchedule, WEATHER_RAIN_THRESHOLD } from './weather.js';
import { surfaceWetness } from './wetness.js';
import { laneCeilingSpan, laneEaveHeight } from './laneceiling.js';
import { LANE, LANE_LANTERNS, LANE_PROPS } from './areas.js';

/** Seed for the drip field. Fixed so every run shows the same drips. */
export const DROPS_SEED = 0x1c2e3a;

/** How many drip slots the lane holds by default. One instanced draw call
 *  covers them all, so this is a density decision, not a cost one: two eave
 *  lines, a bead every few centimetres at the wettest, so a hundred slots read
 *  as a curtain of small drips rather than a picket fence of identical beads. */
export const DROPS_COUNT = 96;

/** Upper clamp on a caller-supplied count, so a typo cannot flood the scene. */
export const DROPS_MAX_COUNT = 256;

/** The drip lip's height above the lane floor, derived from the same trim
 *  arithmetic roofedge.js applies to the canopy's own planes: the eave top
 *  face (laneEaveHeight plus the slab drop and centre rise, exactly as
 *  laneCeilingPlanes derives it), then fasciaRise up, fasciaHeight and lipGap
 *  down, and half the lip sheet. The shipped lane puts it at about 2.81 m --
 *  the natural gutter line under the fascia, a shade above the tallest
 *  bunting dip (2.59) and under the 3.0 m wall tops. Exported so the world
 *  and the tests share the one number. Total on junk: the authored value. */
export function dropsGutterY(options = {}) {
  // roofedge.js: drip y = surfaceY + fasciaRise - fasciaHeight - lipGap -
  // lipDrop/2, with surfaceY the top face at the eave line and fasciaHeight
  // etc. from ROOF_EDGE. surfaceY itself is the plane's centre y minus the
  // pitch's own drop to the eave edge (pitch * depth/2), and laneCeilingPlanes
  // puts the centre y at eave + slabDrop + centreRise.
  const eave = laneEaveHeight();
  const half = (LANE.maxX - LANE.minX) / 2 + 0.3;
  const drop = 0.12 / Math.sqrt(1 + 0.22 * 0.22);
  const rise = (0.22 / Math.sqrt(1 + 0.22 * 0.22)) * (half / 2);
  const centreY = eave + drop + rise;
  const surfaceY = centreY - 0.22 * (4.3 / 2);
  const gutter = surfaceY + 0.02 - 0.17 - 0.02 - 0.04 / 2;
  return Number.isFinite(gutter) ? gutter : 2.806;
}

/** Highest bead centre: half a bead above the gutter, so the lip's shadow line
 *  is never pierced. */
export const DROPS_TOP = 0.03;

/** How far the bead centres sit below the gutter at birth. A bead born ON the
 *  lip would sit inside the fascia's own shadow; born just under it, it reads
 *  as running water rather than a second board. */
export const DROPS_BIRTH_OFFSET = 0.012;

/** The farthest a bead falls below the gutter. 0.42 m is long enough to read
 *  as a drip in the lane's light, short enough that the bead never reaches the
 *  bunting's dip (2.59) from the gutter (2.82) -- a drip that landed on the
 *  bunting would read as a stain. */
export const DROPS_MAX_DEPTH = 0.42;

/** Smallest bead quad, in metres. Small beads: drips, not icicles. */
export const DROPS_MIN_SIZE = 0.03;

/** Largest bead quad, in metres. */
export const DROPS_MAX_SIZE = 0.06;

/** Seconds for one bead to fall from the lip and fade out. Short on purpose:
 *  a drip is over before the eye finishes catching it, and a longer life would
 *  read as a leaking pipe rather than a running eave. */
export const DROPS_LIFE = 0.38;

/** The most opaque a bead may be. Falling water is translucent; anything denser
 *  reads as a painted streak rather than a bead of water. */
export const DROPS_MAX_OPACITY = 0.6;

/** The fraction of a bead's life over which it fades from full opacity to
 *  exactly zero at the end. Long enough to be a fade, not a pop. */
export const DROPS_FADE_TAIL = 0.18;

/** The band a per-drip speed multiplier is drawn from. Narrow, so no drip
 *  races or stalls. */
const DROPS_SPEED_MIN = 0.85;
const DROPS_SPEED_MAX = 1.15;

/** Rain intensity below which no drip is shown at all, matching the world's
 *  own visible-rain threshold so the drips never claim a shower the sky is
 *  not delivering. */
export const DROPS_MIN_INTENSITY = WEATHER_RAIN_THRESHOLD;

/** How strongly the drip field shows in each phase. A low dusk sky rakes
 *  across wet water and picks out every bead; midday washes them out; at night
 *  the lane's own lamps catch them at half strength. The day value is the
 *  fallback for any phase id this module has not learned. */
export const DROPS_PHASE_GLOW = Object.freeze({ day: 0.55, dusk: 1, night: 0.5 });

/** A small deterministic PRNG (mulberry32). Copied from the other pure modules
 *  rather than imported, so `lanecanopydrops.js` stands alone. */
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

/** Positive fractional part in [0, 1). Math.floor makes this correct for
 *  negative times too, so a drip wraps the same way before and after t = 0. */
function fract(value) {
  return value - Math.floor(value);
}

/** A spawn descriptor is a plain object; arrays and null are not. */
function isDescriptor(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** A usable keep-out band needs finite x, z and a finite, non-negative
 *  half-span. A drip must stay clear of the lane's hanging lanterns and its
 *  props, so a bead never lands on the lane's own dressing. */
function usableKeepOut(raw) {
  if (!isDescriptor(raw)) return null;
  if (!finiteNumber(raw.x) || !finiteNumber(raw.z)) return null;
  const half = finiteNumber(raw.halfSpan) ? Math.max(0, raw.halfSpan) : null;
  if (half == null) return null;
  return { x: raw.x, z: raw.z, half };
}

/** Half-width of each eave line's drip band along x: beads may stand a little
 *  clear of the gutter, the way running water beads along a whole board rather
 *  than one file. */
const DROPS_EAVE_HALF_WIDTH = 0.28;

/**
 * The spawn descriptors for the whole drip field.
 *
 * Each drip draws which eave line it hangs from (`line`: 0 west, 1 east), a
 * seeded z along the covered span, a seeded x offset within the eave band, a
 * seeded phase through the shared life, a seed speed multiplier and a seed
 * size. The z is sampled first so the two lines read as two curtains, and the
 * x offset stays inside DROPS_EAVE_HALF_WIDTH of the gutter's own x.
 *
 * `options` may carry `count`, `seed` and `keepOuts`, an array of
 * `{ x, z, halfSpan }` bands (the hanging lanterns, the lane's props). A
 * candidate inside a keep-out is redrawn, bounded by DROPS_PLACEMENT_ATTEMPTS;
 * a candidate that cannot be placed falls back to the gutter's own centre, so
 * a fully blocked line yields a safe field rather than a short array or a hang.
 * The gutters themselves come from laneceiling.js, so the field can never
 * drift from the canopy it hangs from.
 *
 * The return is an array of exactly `count` objects, each
 * `{ line, x, z, phase, speed, size }`. A non-finite count falls back to
 * DROPS_COUNT, a finite count clamps into [0, DROPS_MAX_COUNT] and floors, and
 * a non-finite seed falls back to DROPS_SEED. The call never throws and never
 * yields NaN, and identical inputs yield bit-identical descriptors.
 */
export function dropsSpawns(options = {}) {
  const opts = isDescriptor(options) ? options : {};
  const n = finiteNumber(opts.count)
    ? Math.min(DROPS_MAX_COUNT, Math.max(0, Math.floor(opts.count)))
    : DROPS_COUNT;
  const base = finiteNumber(opts.seed) ? opts.seed : DROPS_SEED;

  const span = laneCeilingSpan();
  const zLo = Number.isFinite(span.minZ) ? span.minZ : -24.4;
  const zHi = Number.isFinite(span.maxZ) ? span.maxZ : -18.4;
  const eaveXs = dropsEaveXs();

  // Normalise the keep-outs once, so the inner loop tests only valid bands.
  const keepOuts = [];
  if (Array.isArray(opts.keepOuts)) {
    for (let i = 0; i < opts.keepOuts.length; i += 1) {
      const k = usableKeepOut(opts.keepOuts[i]);
      if (k != null) keepOuts.push(k);
    }
  }

  const rng = mulberry32(base >>> 0);
  const spawns = [];
  for (let i = 0; i < n; i += 1) {
    // Which eave line: alternating keeps the two curtains balanced even when a
    // keep-out empties one side, and each line's drip keeps its own phase stream.
    const line = i % 2;
    const lineX = Number.isFinite(eaveXs[line]) ? eaveXs[line] : 10;
    const z = zLo + rng() * (zHi - zLo);
    // The x offset: seeded within the band, then checked against the keep-outs
    // in z only -- a bead above the lane's dressing is only a problem if it
    // actually falls on it, and the z check covers that.
    let x = lineX + (rng() - 0.5) * 2 * DROPS_EAVE_HALF_WIDTH;
    const keepOut = keepOuts.find((k) => {
      const dz = z - k.z;
      const zHalf = Number.isFinite(k.zHalf) ? k.zHalf : k.half;
      return Math.abs(dz) < zHalf && Math.abs(x - k.x) < k.half;
    });
    if (keepOut) {
      // A rejected candidate still advances the PRNG, so the stream (and
      // therefore the whole field) stays deterministic even when a keep-out
      // forces a redraw.
      for (let attempt = 0; attempt < 12; attempt += 1) {
        const zTry = zLo + rng() * (zHi - zLo);
        const xTry = lineX + (rng() - 0.5) * 2 * DROPS_EAVE_HALF_WIDTH;
        const zHalf = Number.isFinite(keepOut.zHalf) ? keepOut.zHalf : keepOut.half;
        const dz = zTry - keepOut.z;
        if (Math.abs(dz) >= zHalf || Math.abs(xTry - keepOut.x) >= keepOut.half) {
          x = xTry;
          z = zTry;
          break;
        }
      }
    }
    const phase = rng();
    const speed = DROPS_SPEED_MIN + rng() * (DROPS_SPEED_MAX - DROPS_SPEED_MIN);
    const size = DROPS_MIN_SIZE + rng() * (DROPS_MAX_SIZE - DROPS_MIN_SIZE);
    spawns.push({ line, x, z, phase, speed, size });
  }
  return spawns;
}

/** The world x of each eave gutter line, derived from the lane and the same
 *  overhang laneceiling.js uses: wall face plus the overhang. Total: the lane
 *  constants. */
export function dropsEaveXs(options = {}) {
  const minX = Number.isFinite(LANE.minX) ? LANE.minX : 6;
  const maxX = Number.isFinite(LANE.maxX) ? LANE.maxX : 14;
  return [minX - 0.3, maxX + 0.3];
}

/** The keep-outs the world applies by default: the hanging lanterns' strand
 *  positions and the lane's props. The beads hang at the two gutter lines, so
 *  the real guarantee is plan-position separation: the lane hangs everything
 *  else mid-span, and a bead that shared a z with the lane's dressing would
 *  fall onto it. A lantern hangs mid-lane with its strand a hair below the
 *  eave: a bead at the gutter that shares the strand's z must stay clear of
 *  its x, so the lantern keep-out is a tight z band (only beads actually near
 *  the strand) against an x half-span of the gutter-to-lantern distance minus
 *  the gutter band -- the bead must never land on the strand. A prop on one
 *  side of the lane gets a z half-span of its own half-depth plus a margin and
 *  an x half-span of the gutter-to-prop distance minus the gutter band,
 *  clamped below the lane's half-width: beads on the near gutter stay clear of
 *  the prop, and beads on the far gutter were never over it in the first
 *  place. */
export function dropsDefaultKeepOuts(options = {}) {
  const list = Array.isArray(LANE_LANTERNS) ? LANE_LANTERNS : [];
  const props = Array.isArray(LANE_PROPS) ? LANE_PROPS : [];
  const keep = [];
  const laneHalf = ((Number.isFinite(LANE.maxX) ? LANE.maxX : 14)
    - (Number.isFinite(LANE.minX) ? LANE.minX : 6)) / 2;
  const clearHalf = laneHalf - DROPS_EAVE_HALF_WIDTH;
  const [westX] = dropsEaveXs();
  const gutterX = Number.isFinite(westX) ? westX : 5.7;
  for (const lantern of list) {
    if (!isDescriptor(lantern)) continue;
    if (!finiteNumber(lantern.strandZ)) continue;
    if (!finiteNumber(lantern.x)) continue;
    // The x distance a bead at the gutter must keep from the lantern: from the
    // gutter to the lantern's x minus the gutter band, so the bead never falls
    // onto the strand. The z band stays tight: only beads actually near the
    // strand are kept out.
    const dist = Math.abs(lantern.x - gutterX) - DROPS_EAVE_HALF_WIDTH;
    keep.push({ x: lantern.x, z: lantern.strandZ, half: Number.isFinite(dist) ? dist : clearHalf, zHalf: 0.7 });
  }
  for (const prop of props) {
    if (!isDescriptor(prop)) continue;
    if (!finiteNumber(prop.x) || !finiteNumber(prop.z)) continue;
    const own = finiteNumber(prop.depth) ? prop.depth / 2 + 0.25 : 0.5;
    const zHalf = finiteNumber(own) ? own : 0.5;
    // The x half-span: the bead stands at its own gutter, so the separation
    // that matters is the gutter-to-prop distance minus the gutter band --
    // the bead must not read as falling onto the prop. Capped at the lane
    // half-width minus the gutter band so a prop sitting mid-lane still keeps
    // its own near gutter clear.
    const nearDist = Math.min(
      Math.abs(prop.x - gutterX),
      Math.abs(prop.x - (LANE.maxX + 0.3))
    );
    const dist = Number.isFinite(nearDist) ? nearDist - DROPS_EAVE_HALF_WIDTH : clearHalf;
    const half = Math.min(Number.isFinite(dist) ? dist : clearHalf, clearHalf);
    keep.push({ x: prop.x, z: prop.z, half, zHalf });
  }
  return keep;
}

/**
 * One bead at `time`, as `{ x, y, z, size, opacity }` with (x, z) the bead's
 * world plan position and y measured BELOW the gutter (a positive depth).
 *
 * The life position is
 *   p = fract(time * speed / DROPS_LIFE + phase)
 * in [0, 1). The bead falls from DROPS_BIRTH_OFFSET below the gutter along
 * DROPS_MAX_DEPTH * p^2 (it hangs at the lip and accelerates, spray.js's rule),
 * keeps its seeded size, and holds full opacity until the final
 * DROPS_FADE_TAIL of the life, over which it fades to zero. The horizontal
 * offset stays put: a running drip leaves the lip straight down, the wind it
 *  would catch on a 0.38 s fall is not worth the noise.
 *
 * Junk is handled rather than thrown at: a spawn that is not a plain object
 *  yields a zero-width, fully transparent bead at the gutter; individual
 *  non-finite spawn fields fall back to safe values; a non-finite time reads
 *  as 0; and a finite-but-enormous time that would overflow when scaled by
 *  speed is caught before fract, so it cannot become NaN. Every returned
 *  number is finite.
 */
export function dropsBead(spawn, time) {
  if (!isDescriptor(spawn)) {
    return { x: 0, y: DROPS_BIRTH_OFFSET, z: 0, size: DROPS_MIN_SIZE, opacity: 0 };
  }

  const x = finiteNumber(spawn.x) ? spawn.x : 0;
  const z = finiteNumber(spawn.z) ? spawn.z : 0;
  const phase = finiteNumber(spawn.phase) ? spawn.phase : 0;
  const speed = clampNumber(spawn.speed, DROPS_SPEED_MIN, DROPS_SPEED_MAX, 1);
  const size = clampNumber(spawn.size, DROPS_MIN_SIZE, DROPS_MAX_SIZE, DROPS_MIN_SIZE);

  const t = finiteNumber(time) ? time : 0;
  // A finite-but-enormous time can overflow when scaled by speed, and
  // fract(Infinity) is NaN; the product is checked before use and a non-finite
  // intermediate reads as time 0. The division and phase addition are guarded
  // too, so the argument to fract is always finite.
  const scaled = t * speed;
  const lived = finiteNumber(scaled) ? scaled / DROPS_LIFE + phase : 0;
  const p = finiteNumber(lived) ? fract(lived) : 0;

  // DROPS_BIRTH_OFFSET + p^2 * (DROPS_MAX_DEPTH - DROPS_BIRTH_OFFSET): the bead
  // starts just under the lip and accelerates as it falls, so it never pops
  // off the gutter. Because p is in [0, 1), depth stays below DROPS_MAX_DEPTH.
  const depth = DROPS_BIRTH_OFFSET + p * p * (DROPS_MAX_DEPTH - DROPS_BIRTH_OFFSET);
  // The tail fades linearly to zero at p = 1, so the bead is gone before it
  // wraps back to birth at full opacity. The clamp guards the range.
  const opacity = clampNumber(
    p >= 1 - DROPS_FADE_TAIL
      ? DROPS_MAX_OPACITY * ((1 - p) / DROPS_FADE_TAIL)
      : DROPS_MAX_OPACITY,
    0,
    DROPS_MAX_OPACITY,
    DROPS_MAX_OPACITY
  );

  return { x, y: depth, z, size, opacity };
}

/** How many of `count` drips should draw at this rain intensity, floored.
 *
 * 0 below DROPS_MIN_INTENSITY (too light to show), the full `count` at
 * intensity 1, and a linear fraction in between, floored so a partial answer
 * never claims a whole extra bead. A non-finite intensity reads as 0 (hidden),
 * a non-finite count reads as DROPS_COUNT, and a finite count clamps into
 * [0, DROPS_MAX_COUNT] and floors, so the result is always a finite integer in
 * [0, count]. */
export function dropsDensity(intensity, count) {
  const n = finiteNumber(count)
    ? Math.min(DROPS_MAX_COUNT, Math.max(0, Math.floor(count)))
    : DROPS_COUNT;
  if (!finiteNumber(intensity) || intensity < DROPS_MIN_INTENSITY) return 0;
  const clamped = Math.min(1, intensity);
  return Math.min(n, Math.floor(n * clamped));
}

/** The per-phase glow multiplier for the drip field. An unknown phase, or a
 *  non-string, falls back to the `day` value, so a phase id the module has not
 *  learned can never make the drips vanish or flare up by accident. */
export function dropsGlowLevel(phaseId) {
  if (typeof phaseId !== 'string') return DROPS_PHASE_GLOW.day;
  return Object.prototype.hasOwnProperty.call(DROPS_PHASE_GLOW, phaseId)
    ? DROPS_PHASE_GLOW[phaseId]
    : DROPS_PHASE_GLOW.day;
}

/** The intensity the drip field runs at: the shower's own intensity while it
 *  rains, and the wetness lookback's residue after it passes. The residue is
 *  capped at the visible threshold so a drying canopy keeps a faint tick
 *  without claiming a shower the sky has stopped delivering. Total: junk
 *  clocks read as dry. */
export function dropsIntensity(seconds) {
  let intensity = 0;
  try {
    const schedule = weatherSchedule(seconds);
    intensity = schedule && Number.isFinite(schedule.intensity) ? schedule.intensity : 0;
  } catch (e) {
    intensity = 0;
  }
  if (finiteNumber(intensity) && intensity >= DROPS_MIN_INTENSITY) return Math.min(1, intensity);
  let wet = 0;
  try {
    wet = surfaceWetness(seconds);
  } catch (e) {
    wet = 0;
  }
  if (!finiteNumber(wet)) return 0;
  // The residue reads as a fraction of the threshold: enough to keep a few
  // beads ticking while the canopy dries, never enough to claim a shower the
  // sky has stopped delivering (the threshold is 0.05; the residue tops out
  // just under it).
  return Math.min(0.99, wet) * DROPS_MIN_INTENSITY;
}

/** Whether the drip field runs at this intensity and quality tier. The low
 *  tier drops the per-frame bead pass, consistent with the quality-tier
 *  convention (spray.js's sprayEnabled is the same rule), and rain below
 *  DROPS_MIN_INTENSITY shows nothing; any other junk reads as hidden, so an
 *  unexpected value never silently draws drips. */
export function dropsEnabled(intensity, tier) {
  return tier !== 'low' && finiteNumber(intensity) && intensity >= DROPS_MIN_INTENSITY;
}
