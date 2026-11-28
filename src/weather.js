// Where the light rain falls over the courtyard and meadow, how fast each drop
// falls, how long it is, and how strongly the whole shower reads at each hour,
// decided without a GPU.
//
// The plaza already has puddles, wet streaks and mist, but all of them read as
// "it rained earlier": there is no live weather, no motion in the air to tell
// the eye the sky is actually doing something right now. A field of very thin,
// very fast vertical streaks falling through the scene is one of the cheapest
// cues that the world is alive, and it is the kind of effect a courtyard
// earns: a light shower, not a storm. `world.js` turns these numbers into one
// InstancedMesh of those streaks, so this module owns spawn, fall cycle and
// intensity only.
//
// Six decisions are worth the words.
//
// 1. The shower is intermittent, not continuous. rainIntensityAt() drives a
//    pulse that rises and falls over the 180-second cycle, so the rain comes in
//    waves rather than as a steady curtain. Squaring the sine envelope keeps the
//    dry spells dry and the wet spells brief, which is what reads as weather
//    rather than as a permanent filter.
//
// 2. It is light, and lightest at noon. WEATHER_PHASE_INTENSITY peaks at dusk
//    (0.55), keeps a quarter by day, and a third at night. Day rain under a
//    bright sky is nearly invisible, so the day value is deliberately small; dusk
//    is when the light rakes low and catches every drop.
//
// 3. The drops fall through a tall column. WEATHER_MIN_Y..WEATHER_MAX_Y puts
//    them well above the scene so they read against the sky and the wall behind
//    them rather than as decals on the ground. Each drop falls the full height of
//    its spawn, then reappears at the top, so the field is always full without
//    ever needing a respawn pass.
//
// 4. Fall speed varies. WEATHER_MIN_SPEED..WEATHER_MAX_SPEED spreads the drops
//    across a range, so the column reads as rain rather than as a single
//    curtain moving in lockstep. Faster drops are shorter (WEATHER_MIN_LENGTH)
//    and slower ones longer, the way a real shower streaks.
//
// 5. The field is a full disc, not a ring. Rain is not avoiding the paving, so
//    the spawns cover the whole plaza footprint out to WEATHER_MAX_RADIUS, sampled
//    area-uniform so the drops do not pile at the centre. The same sampler as
//    the haze and mist, so the three layers read as one weather system.
//
// 6. It drops on the low tier. Rain is a per-frame instance-matrix write plus an
//    opacity write, and the low tier already drops the mist, haze and puddle
//    shimmer, so the shower goes with them. rainEnabled() is the gate.
//
// Everything here is seeded (mulberry32, copied rather than imported so the
// module stands alone) and pure: no Three.js, no DOM, no clock, no Math.random.
// Two identical calls produce bit-identical numbers, and every export is total
// -- it guards junk input, and no call can produce NaN or Infinity.

/** Seed for the rain field generator. Fixed so every run builds the same shower. */
export const WEATHER_SEED = 0x5a1b3c;

/** How many drops the field holds by default. One instanced draw call. */
export const WEATHER_COUNT = 80;

/** Upper clamp on a caller-supplied count, so a typo cannot flood the scene. */
export const WEATHER_MAX_COUNT = 400;

/** Innermost spawn radius in metres. Rain covers the whole footprint, centre included. */
export const WEATHER_MIN_RADIUS = 0;

/** Outermost spawn radius in metres, inside the wall's inner face. */
export const WEATHER_MAX_RADIUS = 18;

/** Lowest spawn height in metres above the ground. */
export const WEATHER_MIN_Y = 6;

/** Highest spawn height in metres. */
export const WEATHER_MAX_Y = 18;

/** Slowest fall speed in metres per second. */
export const WEATHER_MIN_SPEED = 5;

/** Fastest fall speed in metres per second. */
export const WEATHER_MAX_SPEED = 13;

/** Shortest drop streak in metres. */
export const WEATHER_MIN_LENGTH = 0.3;

/** Longest drop streak in metres. */
export const WEATHER_MAX_LENGTH = 0.9;

/** Peak horizontal drift in metres from the spawn. */
export const WEATHER_DRIFT = 2.5;

/** How strongly the shower reads in each phase. Frozen. Dusk peaks; day is
 *  faint under a bright sky; night keeps a thin sheen. */
export const WEATHER_PHASE_INTENSITY = Object.freeze({ day: 0.25, dusk: 0.55, night: 0.35 });

/** Intensity at or above which the shower counts as "raining". */
export const WEATHER_RAIN_THRESHOLD = 0.05;

/** Length of the day cycle in seconds, matching src/daynight.js. */
export const CYCLE_SECONDS = 180;

/** Largest radius a caller may ask for, in metres. */
const MAX_SANE_RADIUS = 1e6;

/** Largest height a caller may ask for, in metres. */
const MAX_SANE_HEIGHT = 1e6;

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

function clampNumber(value, lo, hi, fallback = lo) {
  if (!finiteNumber(value)) return fallback;
  return Math.min(hi, Math.max(lo, value));
}

function isDescriptor(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function rainIntensityAt(seconds) {
  if (!finiteNumber(seconds)) return 0;
  const t = ((seconds % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
  let phaseId = 'day';
  if (t >= 70 && t < 105) phaseId = 'dusk';
  else if (t >= 105) phaseId = 'night';
  const base = Object.prototype.hasOwnProperty.call(WEATHER_PHASE_INTENSITY, phaseId)
    ? WEATHER_PHASE_INTENSITY[phaseId]
    : WEATHER_PHASE_INTENSITY.day;
  const pulse = Math.max(0, Math.sin((2 * Math.PI * t) / 60));
  const envelope = pulse * pulse;
  const value = base * envelope;
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function phaseAtId(seconds) {
  const t = ((seconds % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
  if (t >= 70 && t < 105) return 'dusk';
  if (t >= 105) return 'night';
  return 'day';
}

export function weatherSchedule(seconds) {
  if (!finiteNumber(seconds)) {
    return { intensity: 0, raining: false, phaseId: 'day' };
  }
  const intensity = rainIntensityAt(seconds);
  return {
    intensity,
    raining: intensity >= WEATHER_RAIN_THRESHOLD,
    phaseId: phaseAtId(seconds)
  };
}

export function raindropSpawns(options = {}) {
  const opts = isDescriptor(options) ? options : {};
  const {
    count = WEATHER_COUNT,
    seed = WEATHER_SEED,
    minRadius = WEATHER_MIN_RADIUS,
    maxRadius = WEATHER_MAX_RADIUS,
    minY = WEATHER_MIN_Y,
    maxY = WEATHER_MAX_Y
  } = opts;

  const n = finiteNumber(count)
    ? Math.min(WEATHER_MAX_COUNT, Math.max(0, Math.floor(count)))
    : WEATHER_COUNT;
  const base = finiteNumber(seed) ? seed : WEATHER_SEED;
  let lo = clampNumber(minRadius, 0, MAX_SANE_RADIUS, WEATHER_MIN_RADIUS);
  let hi = clampNumber(maxRadius, 0, MAX_SANE_RADIUS, WEATHER_MAX_RADIUS);
  if (lo > hi) { const s = lo; lo = hi; hi = s; }
  const lo2 = lo * lo;
  const hi2 = hi * hi;

  let yLo = clampNumber(minY, 0, MAX_SANE_HEIGHT, WEATHER_MIN_Y);
  let yHi = clampNumber(maxY, 0, MAX_SANE_HEIGHT, WEATHER_MAX_Y);
  if (yLo > yHi) { const s = yLo; yLo = yHi; yHi = s; }

  const rng = mulberry32(base >>> 0);
  const spawns = [];
  for (let i = 0; i < n; i += 1) {
    const angle = rng() * Math.PI * 2;
    let radius;
    if (lo === 0) {
      radius = hi * Math.sqrt(rng());
    } else {
      radius = Math.sqrt(lo2 + rng() * (hi2 - lo2));
    }
    const y = yLo + rng() * (yHi - yLo);
    const speed = WEATHER_MIN_SPEED + rng() * (WEATHER_MAX_SPEED - WEATHER_MIN_SPEED);
    // faster drops are shorter
    const tSpeed = (speed - WEATHER_MIN_SPEED) / (WEATHER_MAX_SPEED - WEATHER_MIN_SPEED);
    const size = WEATHER_MAX_LENGTH - tSpeed * (WEATHER_MAX_LENGTH - WEATHER_MIN_LENGTH);
    const phase = rng();
    const driftX = rng() * Math.PI * 2;
    const driftZ = rng() * Math.PI * 2;
    spawns.push({
      x: Math.cos(angle) * radius,
      y,
      z: Math.sin(angle) * radius,
      speed,
      size,
      phase,
      driftX,
      driftZ
    });
  }
  return spawns;
}

export function raindropPosition(spawn, time) {
  const t = finiteNumber(time) ? time : 0;
  if (!isDescriptor(spawn)) {
    return { x: 0, y: 0, z: 0 };
  }
  // A descriptor with no usable position is junk: no drop to fall.
  if (!finiteNumber(spawn.x) && !finiteNumber(spawn.y) && !finiteNumber(spawn.z)) {
    return { x: 0, y: 0, z: 0 };
  }
  const sx = finiteNumber(spawn.x) ? spawn.x : 0;
  const sy = finiteNumber(spawn.y) ? spawn.y : 10;
  const sz = finiteNumber(spawn.z) ? spawn.z : 0;
  const speed = clampNumber(spawn.speed, 0.1, WEATHER_MAX_SPEED * 2, 5);
  const phase = finiteNumber(spawn.phase) ? spawn.phase : 0;
  const driftX = finiteNumber(spawn.driftX) ? spawn.driftX : 0;
  const driftZ = finiteNumber(spawn.driftZ) ? spawn.driftZ : 0;

  const fallDistance = Math.max(0.1, sy);
  const cycle = fallDistance / speed;
  const safeCycle = cycle > 0 ? cycle : 1;
  let elapsed = (t + phase * safeCycle) % safeCycle;
  if (elapsed < 0) elapsed += safeCycle;
  if (!Number.isFinite(elapsed)) elapsed = 0;
  const y = Math.max(0, sy - speed * elapsed);

  let x = sx + WEATHER_DRIFT * 0.15 * Math.sin(t * 0.6 + driftX);
  let z = sz + WEATHER_DRIFT * 0.15 * Math.cos(t * 0.6 + driftZ);
  if (!Number.isFinite(x)) x = sx;
  if (!Number.isFinite(y)) return { x: 0, y: 0, z: 0 };
  if (!Number.isFinite(z)) z = sz;
  return { x, y, z };
}

export function rainEnabled(tier) {
  return tier !== 'low';
}