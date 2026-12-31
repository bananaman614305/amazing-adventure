// The rain splash rings on the courtyard floor, decided without a GPU.
//
// A shower in this game already has everything but the moment of contact: the
// plaza is puddled, the paving is wet and streaked, mist and haze hang in the
// middle distance and a light rain is already falling. What is missing is the
// "now" cue -- the instant a drop lands on stone. A ring that is born at a
// drop's impact, races outwards and is gone in under half a second reads as a
// splash rather than as a ripple, and a field of them ticking over all across the
// paving ties the falling rain to the ground it lands on. `world.js` turns these
// numbers into one InstancedMesh of flat rings lying a hair above the paving;
// this module owns only the decisions, so the whole effect is one draw call and
// the timing can be pinned by tests with no renderer in the way.
//
// Four choices are worth the words.
//
// 1. A splash is short and a ripple is not. The fountain's rings (ripples.js)
//    live for seconds because standing water carries a wave a long way; a drop
//    landing on wet stone throws up a crown that collapses almost at once.
//    SPLASH_LIFE is therefore a fraction of a second, and SPLASH_MAX_RADIUS is a
//    few tens of centimetres rather than a metre. Getting this wrong in either
//    direction is what makes rain read as either a pulse or a decal.
//
// 2. Many sites, few rings each. A shower is thousands of drops a second, so the
//    cue comes from density, not from any one ring: SPLASH_COUNT sites each carry
//    SPLASH_RINGS_PER_SITE rings staggered through the life, so a single site
//    reads as a continuous tick rather than a heartbeat and the field as a whole
//    never blinks in unison. One instanced draw call covers the lot.
//
// 3. The rings land on open ground, not on props. Placement is seeded rejection
//    sampling over the courtyard square with a bounded attempt count: a candidate
//    inside any caller keep-out circle (the fountain apron, the lane props) is
//    thrown away and redrawn, and if the square is so crowded that no candidate
//    can be found the site falls back to a safe centre rather than landing on
//    stonework. The bound is what keeps the call total; the fallback is what
//    keeps it honest when a caller blocks the whole square. The world lifts each
//    ring to the surface under it (surfaceHeightAt), so a site over the lane or
//    the grass still splashes on that surface rather than on a single plane.
//
// 4. The stack of ground overlays has a strict order. A splash ring must sit
//    above the paving to beat z-fighting but below the puddles, or it would draw
//    a bright ring on top of standing water it should be sinking into:
//    contact decal 2 mm, moss 3 mm, splash ring SPLASH_GROUND_LIFT (6 mm), puddle
//    12 mm (PUDDLE_WATER_Y). Each layer is a distinct height, so none can share a
//    plane and flicker.
//
// Round 264 adds the lane's open ends. splashSpawns samples only the plaza
// square ([-17, 17]), and the lane box lies mostly outside it -- so the two
// open-sky strips at the lane's ends (the gate approach z -18.4..-17.5 and the
// far dark end z -26..-24.4, where rain is visibly falling) got no impact
// rings at all while their ground was soaked. splashLaneSpawns scatters a few
// sites only in those strips (never under the canopy, whose rain is hidden,
// and never inside a prop's keep-out), and the world puts them in their own
// instanced mesh that follows the same intensity and tier gates as the plaza
// field. The strips are derived from areas.js LANE and laneceiling.js's
// ceiling span, the same constants the canopy geometry and the covered-rain
// rule read, so the rings cannot claim rain where the streaks are hidden.
//
// Everything here is seeded (mulberry32, copied rather than imported so the
// module stands alone) and pure: no Three.js, no DOM, no clock, no Math.random.
// Two identical calls produce bit-identical fields, and every export is total --
// it guards junk input, and no call can produce NaN or Infinity.
import { LANE } from './areas.js';
import { LANE_EAVE_OVERHANG, laneCeilingSpan } from './laneceiling.js';
import { rainCoveredPoint } from './raincover.js';

/** Seed for the splash field. Fixed so every run wets the same stones. */
export const SPLASH_SEED = 0x5a0c91;

/** How many splash sites the plaza shows by default. One instanced draw call
 *  covers them all and every ring they carry, so this is a look decision, not a
 *  cost one: enough that a shower ticks all over the paving, few enough that the
 *  rings stay individual events rather than a sheet of noise. */
export const SPLASH_COUNT = 28;

/** Upper clamp on a caller-supplied count, so a junk number cannot ask for an
 *  unbounded array of sites. */
export const SPLASH_MAX_COUNT = 96;

/** Half-extent of the courtyard square, in metres. This is the same 17 the other
 *  ground scatterers use (PUDDLE_DEFAULT_WORLD_HALF in puddles.js, the default
 *  worldHalf in haze.js and mist.js): the paved square inside the wall margin is
 *  roughly 34 m on a side, so a splash sampled inside [-17, 17] on both axes
 *  lands on the courtyard floor. */
export const SPLASH_PLAZA_HALF = 17;

/** How many splash sites the lane's open ends carry by default. The two open
 *  strips together are about 11 m^2 of soaked floor, an eighth of the plaza's
 *  paved area, and the plaza field is 28 sites over it, so ten gives the ends
 *  the same ring density without a second full-size field. */
export const SPLASH_LANE_COUNT = 10;

/** Seed for the lane-end splash field, separate from the plaza seed so the
 *  two fields never repeat the same jitter. */
export const SPLASH_LANE_SEED = 0x3c1d5b;

/** Seconds for one ring to expand from nothing to SPLASH_MAX_RADIUS and fade out.
 *  Short on purpose -- a splash is over before the eye finishes catching it. */
export const SPLASH_LIFE = 0.5;

/** Rings per site. Two is the smallest number that reads as a repeating tick
 *  rather than a single pop, and it keeps the instanced mesh small. */
export const SPLASH_RINGS_PER_SITE = 2;

/** The radius a ring reaches just before it has fully faded, in metres. Small:
 *  a drop on stone wets a patch the size of a hand, not a metre of floor. */
export const SPLASH_MAX_RADIUS = 0.28;

/** The band thickness of a newborn ring, in metres. A splash is born as a tight
 *  bright rim, not a wide hoop. */
export const SPLASH_BAND_BIRTH = 0.02;

/** The thinnest a splash's band may become, in metres. A ring that thinned to a
 *  hairline would alias into a dotted line in software rasterisation, so the band
 *  is floored here rather than allowed to reach zero. */
export const SPLASH_MIN_BAND = 0.008;

/** How much of a ring's band it sheds over its life. 0.6 leaves a ring
 *  noticeably finer at the rim without it vanishing before the fade does. */
export const SPLASH_THIN = 0.6;

/** The most opaque a fresh ring may be. A splash is a brief bright catch of
 *  light on wet stone, not a painted white hoop; anything denser reads as chalk. */
export const SPLASH_MAX_OPACITY = 0.3;

/** The fraction of a ring's life over which its opacity is exactly zero. The ring
 *  has already vanished by the time it wraps back to birth, so it never pops. */
export const SPLASH_FADE_TAIL = 0.05;

/** Rain intensity below which no splash is shown at all. A drizzle this light
 *  does not visibly wet the paving, so drawing rings for it would claim a shower
 *  the sky is not delivering. */
export const SPLASH_MIN_INTENSITY = 0.12;

/** Height of the ring plane above the paving, in metres. This is a LIFT above
 *  the surface, not an absolute world height, and it is the second-lowest of the
 *  ground overlays so the stack stays ordered: contact decal 2 mm
 *  (SHADOW_DECAL_LIFT), moss 3 mm (MOSS_DECAL_LIFT), splash ring 6 mm here, then
 *  puddle 12 mm (PUDDLE_WATER_Y). A splash sits above the stone it lands on and
 *  below the standing water it should sink into, and no two layers share a plane. */
export const SPLASH_GROUND_LIFT = 0.006;

/** The band a per-site speed multiplier is drawn from, and the band a
 *  caller-supplied speed is clamped into. A little variation keeps the sites from
 *  ticking in lockstep; narrow, so none races or stalls. */
export const SPLASH_SPEED_MIN = 0.9;
export const SPLASH_SPEED_MAX = 1.1;

/** Smallest per-site size multiplier. */
export const SPLASH_MIN_SIZE = 0.8;

/** Largest per-site size multiplier. */
export const SPLASH_MAX_SIZE = 1.2;

/** How many candidates each site may try before it gives up and falls back to
 *  the centre. Bounded so a caller who blocks the whole square gets a short,
 *  honest answer rather than an infinite loop. */
const SPLASH_PLACEMENT_ATTEMPTS = 24;

/** A small deterministic PRNG (mulberry32). Copied from the other pure modules
 *  rather than imported, so `splash.js` stays independent of them. */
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

/** Positive fractional part in [0, 1). Math.floor makes this correct for negative
 *  times too, so a ring wraps the same way before and after t = 0. */
function fract(value) {
  return value - Math.floor(value);
}

/** A descriptor is a plain object; arrays and null are not. */
function isDescriptor(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** A usable keep-out circle needs finite x and z and a finite, non-negative
 *  radius. `r` is the canonical field; `radius` is accepted as an alias because
 *  the other scatterers hand out circles shaped that way. */
function usableCircle(circle) {
  if (!isDescriptor(circle)) return null;
  if (!finiteNumber(circle.x) || !finiteNumber(circle.z)) return null;
  const r = finiteNumber(circle.r) ? circle.r : finiteNumber(circle.radius) ? circle.radius : null;
  if (r == null || r < 0) return null;
  return { x: circle.x, z: circle.z, r };
}

/** True when a candidate site may go here: the point must sit inside the paved
 *  square and outside every keep-out circle. Comparisons are on squared
 *  distances to avoid a sqrt in the inner loop. Never throws: junk is rejected. */
function placeable(x, z, limit, circles) {
  if (!finiteNumber(x) || !finiteNumber(z)) return false;
  if (Math.abs(x) > limit || Math.abs(z) > limit) return false;
  for (let i = 0; i < circles.length; i += 1) {
    const c = circles[i];
    const dx = x - c.x;
    const dz = z - c.z;
    if (dx * dx + dz * dz < c.r * c.r) return false;
  }
  return true;
}

/**
 * The spawn descriptors for every splash site.
 *
 * Each descriptor is `{ x, z, phase, speed, size }`:
 *   - `x` and `z` are metres from the plaza centre, sampled uniformly in the
 *     square [-SPLASH_PLAZA_HALF, SPLASH_PLAZA_HALF] and rejected if they fall
 *     inside any keep-out circle;
 *   - `phase` is a [0, 1) offset so two sites never tick in lockstep;
 *   - `speed` is a per-site multiplier in [SPLASH_SPEED_MIN, SPLASH_SPEED_MAX];
 *   - `size` is a per-site scale multiplier in [SPLASH_MIN_SIZE, SPLASH_MAX_SIZE].
 *
 * `options` may carry `count`, `seed` and `circles`, an array of
 * `{ x, z, radius }` (or `{ x, z, r }`) keep-out circles. Malformed circles are
 * skipped rather than throwing.
 *
 * The return is an array of exactly `count` objects. A non-finite count falls
 * back to SPLASH_COUNT, a finite count clamps into [0, SPLASH_MAX_COUNT] and
 * floors, and a non-finite seed falls back to SPLASH_SEED. A candidate that
 * cannot be placed within SPLASH_PLACEMENT_ATTEMPTS tries falls back to the
 * centre, so a fully blocked square yields a field of safe points rather than a
 * short array or a hang. The call never throws and never yields NaN, and
 * identical inputs yield bit-identical descriptors.
 */
export function splashSpawns(options = {}) {
  const opts = isDescriptor(options) ? options : {};
  const n = finiteNumber(opts.count)
    ? Math.min(SPLASH_MAX_COUNT, Math.max(0, Math.floor(opts.count)))
    : SPLASH_COUNT;
  const base = finiteNumber(opts.seed) ? opts.seed : SPLASH_SEED;
  const limit = SPLASH_PLAZA_HALF;

  // Normalise the keep-outs once, so the inner loop tests only valid circles.
  const circles = [];
  if (Array.isArray(opts.circles)) {
    for (let i = 0; i < opts.circles.length; i += 1) {
      const c = usableCircle(opts.circles[i]);
      if (c != null) circles.push(c);
    }
  }

  const rng = mulberry32(base >>> 0);
  const spawns = [];
  for (let i = 0; i < n; i += 1) {
    let x = 0;
    let z = 0;
    // A rejected candidate still advances the PRNG, so the stream (and therefore
    // the whole field) stays deterministic even when a keep-out forces a redraw.
    for (let attempt = 0; attempt < SPLASH_PLACEMENT_ATTEMPTS; attempt += 1) {
      const cx = -limit + rng() * 2 * limit;
      const cz = -limit + rng() * 2 * limit;
      if (!placeable(cx, cz, limit, circles)) continue;
      x = cx;
      z = cz;
      break;
    }
    // If every attempt was rejected, (0, 0) is the safe fallback: it is the
    // plaza centre, and a caller who blocks even that has asked for the
    // impossible. The alternative -- dropping the site -- would make the count
    // depend on the keep-outs in a way no caller expects.
    const phase = rng();
    const speed = SPLASH_SPEED_MIN + rng() * (SPLASH_SPEED_MAX - SPLASH_SPEED_MIN);
    const size = SPLASH_MIN_SIZE + rng() * (SPLASH_MAX_SIZE - SPLASH_MIN_SIZE);
    spawns.push({ x, z, phase, speed, size });
  }
  return spawns;
}

/**
 * One ring of one site at `time`, as `{ x, y, z, radius, band, alpha }`.
 *
 * `index` is the ring's slot within its site: 0 is the youngest of the
 * SPLASH_RINGS_PER_SITE rings, the last is the oldest. The slot is folded into
 * the life position as `index / SPLASH_RINGS_PER_SITE`, so the rings of one site
 * sit evenly spaced through the life and a single site reads as a repeating tick
 * rather than a single pop.
 *
 * The life position is
 *   progress = frac(time * speed / SPLASH_LIFE + phase + index / RINGS_PER_SITE)
 * which lies in [0, 1). Radius grows linearly from 0 at progress 0 to
 * SPLASH_MAX_RADIUS as progress approaches 1; band starts at
 * SPLASH_BAND_BIRTH * size and sheds SPLASH_THIN of it over the life, floored at
 * SPLASH_MIN_BAND; alpha falls from SPLASH_MAX_OPACITY and is exactly 0 over the
 * final SPLASH_FADE_TAIL, so a ring is gone before it wraps back to birth and
 * never pops. The ring lies at a constant SPLASH_GROUND_LIFT above the paving.
 *
 * Junk is handled rather than thrown at: a spawn that is not a plain object
 * yields an invisible ring at the origin; individual non-finite spawn fields fall
 * back to safe values; a non-finite `time` reads as 0; and a finite-but-enormous
 * time that would overflow when scaled by speed is caught before fract, so it
 * cannot become NaN. Every returned number is finite and bounded.
 */
export function splashRing(spawn, index, time) {
  if (!isDescriptor(spawn)) {
    const birthBand = SPLASH_BAND_BIRTH * SPLASH_MIN_SIZE;
    return {
      x: 0, y: SPLASH_GROUND_LIFT, z: 0, radius: 0,
      band: Math.min(birthBand, Math.max(SPLASH_MIN_BAND, birthBand)), alpha: 0
    };
  }

  const x0 = finiteNumber(spawn.x) ? spawn.x : 0;
  const z0 = finiteNumber(spawn.z) ? spawn.z : 0;
  const phase = finiteNumber(spawn.phase) ? spawn.phase : 0;
  const speed = clampNumber(spawn.speed, SPLASH_SPEED_MIN, SPLASH_SPEED_MAX, 1);
  const size = clampNumber(spawn.size, SPLASH_MIN_SIZE, SPLASH_MAX_SIZE, SPLASH_MIN_SIZE);

  const t = finiteNumber(time) ? time : 0;
  const slot = finiteNumber(index)
    ? Math.min(SPLASH_RINGS_PER_SITE - 1, Math.max(0, Math.floor(index)))
    : 0;

  // The slot stagger is what turns one site into a repeating tick; dividing by
  // the ring count spaces them evenly through the life.
  // A finite-but-enormous time can overflow when scaled by speed OR when divided
  // by a life shorter than a second (SPLASH_LIFE doubles the value), and
  // fract(Infinity) is NaN. Every intermediate is checked before the next step,
  // so a non-finite result reads as time 0 rather than leaking NaN into a ring.
  // Phase is folded in the same step so the argument to fract is always finite.
  const scaled = t * speed;
  const divided = finiteNumber(scaled) ? scaled / SPLASH_LIFE : 0;
  const lived = finiteNumber(divided) ? divided + phase + slot / SPLASH_RINGS_PER_SITE : 0;
  const progress = fract(lived);

  const radius = SPLASH_MAX_RADIUS * progress;

  // The band is a world thickness, not a scale, so it can narrow independently
  // of the radius. It starts at the spawn's birth thickness and sheds SPLASH_THIN
  // of it over the life, floored so it never aliases to a hairline.
  const birthBand = SPLASH_BAND_BIRTH * size;
  const band = Math.min(birthBand, Math.max(SPLASH_MIN_BAND, birthBand * (1 - SPLASH_THIN * progress)));

  // Snap the tail to exactly zero: a ring that has reached full radius must be
  // invisible before it wraps back to birth, or it pops. The clamp keeps the
  // value inside [0, SPLASH_MAX_OPACITY] regardless of progress.
  const alpha = progress >= 1 - SPLASH_FADE_TAIL
    ? 0
    : clampNumber(SPLASH_MAX_OPACITY * (1 - progress), 0, SPLASH_MAX_OPACITY, 0);

  return { x: x0, y: SPLASH_GROUND_LIFT, z: z0, radius, band, alpha };
}

/**
 * The open-sky strips at the lane's two ends, as `[{ minX, maxX, minZ, maxZ }]`:
 * the gate approach (from the ceiling's south edge to LANE.maxZ) and the far
 * dark end (from LANE.minZ to the ceiling's north edge). Derived from the same
 * areas.js LANE box and laneceiling.js ceiling span the canopy and the covered
 * rain rule read. Total: junk constants collapse to an empty list.
 */
export function splashLaneStrips() {
  const span = laneCeilingSpan();
  const x0 = finiteNumber(LANE.minX) ? LANE.minX : 0;
  const x1 = finiteNumber(LANE.maxX) ? LANE.maxX : 0;
  const z0 = finiteNumber(LANE.minZ) ? LANE.minZ : 0;
  const z1 = finiteNumber(LANE.maxZ) ? LANE.maxZ : 0;
  const c0 = finiteNumber(span.minZ) ? span.minZ : z0;
  const c1 = finiteNumber(span.maxZ) ? span.maxZ : z1;
  const strips = [];
  // The gate approach: from the canopy's open south edge out to the lane's
  // mouth. The overhang is left out of the ring strips on purpose -- the small
  // lip beyond the ceiling line is still under the eave, where the drop has
  // already hit the roof.
  if (c1 < z1) strips.push({ minX: x0, maxX: x1, minZ: c1, maxZ: z1 });
  if (z0 < c0) strips.push({ minX: x0, maxX: x1, minZ: z0, maxZ: c0 });
  return strips;
}

/**
 * The spawn descriptors for the splash sites in the lane's open ends.
 *
 * Same descriptor shape as splashSpawns (`{ x, z, phase, speed, size }`), but
 * every site is sampled uniformly across the two open strips
 * (splashLaneStrips: gate approach and far dark end), weighted by strip
 * length, and rejected if it falls inside a keep-out circle or under the
 * canopy box (raincover.js rainCoveredPoint) -- the same box the hidden rain
 * streaks and the damp floor read. `options` may carry `count`, `seed` and
 * `circles` like splashSpawns. A candidate that cannot be placed within
 * SPLASH_PLACEMENT_ATTEMPTS tries falls back to the strip midpoint of the
 * gate approach (open sky, clear of the props), never to the plaza centre,
 * so a fully blocked lane can still never put a ring under the roof. Total:
 * junk options fall back to the defaults and identical inputs are
 * bit-identical.
 */
export function splashLaneSpawns(options = {}) {
  const opts = isDescriptor(options) ? options : {};
  const n = finiteNumber(opts.count)
    ? Math.min(SPLASH_MAX_COUNT, Math.max(0, Math.floor(opts.count)))
    : SPLASH_LANE_COUNT;
  const base = finiteNumber(opts.seed) ? opts.seed : SPLASH_LANE_SEED;
  const strips = splashLaneStrips();

  const circles = [];
  if (Array.isArray(opts.circles)) {
    for (let i = 0; i < opts.circles.length; i += 1) {
      const c = usableCircle(opts.circles[i]);
      if (c != null) circles.push(c);
    }
  }

  const spawns = [];
  if (n === 0 || strips.length === 0) return spawns;

  let total = 0;
  for (const s of strips) total += Math.max(0, s.maxZ - s.minZ);

  // The fallback used when every random attempt is rejected: a deterministic
  // scan of a coarse grid over the strips, taking the first open, clear point
  // so a fully blocked lane still prefers a spot off the props. Only if even
  // the grid is blocked everywhere does it use the gate-approach midpoint.
  // Prefer the gate-approach strip (the one touching LANE.maxZ) for the
  // fallback midpoint; strips are ordered gate first, then far end.
  const gate = strips.find((r) => r.maxZ === LANE.maxZ) || strips[strips.length - 1];
  const blockedAt = (cx, cz) => {
    if (rainCoveredPoint(cx, cz)) return true;
    for (let k = 0; k < circles.length; k += 1) {
      const c = circles[k];
      const dx = cx - c.x;
      const dz = cz - c.z;
      if (dx * dx + dz * dz < c.r * c.r) return true;
    }
    return false;
  };
  let fallback = {
    x: (gate.minX + gate.maxX) / 2,
    z: (gate.minZ + gate.maxZ) / 2
  };
  let found = false;
  for (let si = 0; si < strips.length && !found; si += 1) {
    const s = strips[si];
    for (let gx = 1; gx <= 7 && !found; gx += 1) {
      for (let gz = 1; gz <= 3 && !found; gz += 1) {
        const cx = s.minX + (gx / 8) * (s.maxX - s.minX);
        const cz = s.minZ + (gz / 4) * (s.maxZ - s.minZ);
        if (!blockedAt(cx, cz)) { fallback = { x: cx, z: cz }; found = true; }
      }
    }
  }
  if (!found) {
    // Keep the gate midpoint only if it is genuinely open and clear; if even
    // that is blocked, the caller asked for the impossible and the midpoint
    // stays as the safe, still-uncovered answer (it is always in the open
    // strip by construction, since the strips are the open ends).
    fallback = {
      x: (gate.minX + gate.maxX) / 2,
      z: (gate.minZ + gate.maxZ) / 2
    };
  }

  const rng = mulberry32(base >>> 0);
  for (let i = 0; i < n; i += 1) {
    let x = fallback.x;
    let z = fallback.z;
    // A rejected candidate still advances the PRNG, so the stream stays
    // deterministic when a keep-out forces a redraw.
    for (let attempt = 0; attempt < SPLASH_PLACEMENT_ATTEMPTS; attempt += 1) {
      const ux = rng();
      const uz = rng();
      let pick = strips[0];
      let acc = 0;
      for (const s of strips) {
        acc += Math.max(0, s.maxZ - s.minZ);
        if (uz * total <= acc) { pick = s; break; }
      }
      const cx = pick.minX + ux * (pick.maxX - pick.minX);
      const cz = pick.minZ + rng() * (pick.maxZ - pick.minZ);
      if (blockedAt(cx, cz)) continue;
      x = cx;
      z = cz;
      break;
    }
    const phase = rng();
    const speed = SPLASH_SPEED_MIN + rng() * (SPLASH_SPEED_MAX - SPLASH_SPEED_MIN);
    const size = SPLASH_MIN_SIZE + rng() * (SPLASH_MAX_SIZE - SPLASH_MIN_SIZE);
    spawns.push({ x, z, phase, speed, size });
  }
  return spawns;
}

/**
 * How many of `count` sites should draw at this rain intensity, floored.
 *
 * 0 below SPLASH_MIN_INTENSITY (too light to show), the full `count` at
 * intensity 1, and a linear fraction in between, floored so a partial answer
 * never claims a whole extra ring. A non-finite intensity reads as 0 (hidden),
 * a non-finite count reads as SPLASH_COUNT, and a finite count clamps into
 * [0, SPLASH_MAX_COUNT] and floors, so the result is always a finite integer in
 * [0, count].
 */
export function splashDensity(intensity, count) {
  const n = finiteNumber(count)
    ? Math.min(SPLASH_MAX_COUNT, Math.max(0, Math.floor(count)))
    : SPLASH_COUNT;
  if (!finiteNumber(intensity) || intensity < SPLASH_MIN_INTENSITY) return 0;
  const clamped = Math.min(1, intensity);
  return Math.min(n, Math.floor(n * clamped));
}

/** How strongly splash rings catch the light in each phase. A low dusk sky rakes
 *  across wet stone and picks out every ring; midday washes them out; at night
 *  there is little light to catch, so they stay a faint glint. The day value is
 *  the fallback for any phase id this module has not learned, so a new phase can
 *  never make the ground flare or go black by accident. */
export const SPLASH_PHASE_GLOW = Object.freeze({ day: 0.75, dusk: 1, night: 0.5 });

/** The per-phase glow multiplier for the splash field. An unknown phase, or a
 *  non-string, falls back to the `day` value. Always finite and positive. */
export function splashGlowLevel(phaseId) {
  if (typeof phaseId !== 'string') return SPLASH_PHASE_GLOW.day;
  return Object.prototype.hasOwnProperty.call(SPLASH_PHASE_GLOW, phaseId)
    ? SPLASH_PHASE_GLOW[phaseId]
    : SPLASH_PHASE_GLOW.day;
}

/** Whether the splash field runs at this rain intensity and quality tier. The
 *  low tier drops the per-frame ring pass, consistent with the quality-tier
 *  convention, and rain below SPLASH_MIN_INTENSITY shows nothing; any other junk
 *  reads as hidden, so an unexpected value never silently draws rings. */
export function splashVisible(intensity, tier) {
  return tier !== 'low' && finiteNumber(intensity) && intensity >= SPLASH_MIN_INTENSITY;
}