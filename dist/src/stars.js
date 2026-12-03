// The night sky's star field.
//
// A dome full of points is the cheapest way to make the night sky read as a
// sky rather than a flat dark disc: a few hundred points on the inside of the
// 120 m dome, additive-blended so they glow, fading in at dusk and out at dawn.
//
// Everything decision-shaped is pure here so it can be unit-tested without a
// GPU: how many stars, where they sit, how bright the field is per phase, and
// how each star twinkles. `world.js` only turns these numbers into a Points
// mesh and applies them each frame.
//
// Positions are deterministic (seeded) so a screenshot taken twice looks the
// same and a save never changes the sky. There is no Math.random in the sim.

import { phaseAt, wrapClock } from './daynight.js';

/** How many points the field carries. Cheap either way; 260 reads as a real
 *  sky without crowding the dome on a phone. */
export const STAR_COUNT = 260;

/** Radius the points sit at, just inside the 120 m dome so they never clip. */
export const STAR_FIELD_RADIUS = 116;

/** Minimum elevation in dome space (y / radius). Below this the horizon fog
 *  would swallow the star, so they are kept above the haze band. */
export const STAR_MIN_ELEVATION = 0.06;

/** Seed for the position generator. Fixed so the field is identical every run. */
export const STAR_SEED = 0x9e3779b9;

/**
 * Half-width of a star-field fade window, in seconds. Stars do not step at a
 * phase boundary; they blend across the window so the dome never pops between
 * night and day. Twelve seconds out of a 180-second cycle is long enough to
 * read as a fade and short enough to stay imperceptible in play.
 */
export const STAR_BLEND_WINDOW = 12;

/**
 * A small deterministic PRNG (mulberry32). Returns a function yielding 0..1.
 * Used for star positions and colours so nothing here touches Math.random.
 */
export function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t = (t + 0x6D2B79F5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic star positions on the dome. Returns an array of {x, y, z}
 * already scaled to STAR_FIELD_RADIUS. Every entry sits above the horizon.
 */
export function starPositions(count = STAR_COUNT, seed = STAR_SEED) {
  const rng = mulberry32(seed);
  const out = [];
  let attempts = 0;
  const limit = count * 30;
  while (out.length < count && attempts < limit) {
    attempts += 1;
    // Uniform point on the unit sphere: u = cos(theta) in [-1, 1].
    const u = rng() * 2 - 1;
    if (u < STAR_MIN_ELEVATION) continue;
    const phi = rng() * Math.PI * 2;
    const r = Math.sqrt(Math.max(0, 1 - u * u));
    const x = r * Math.cos(phi);
    const y = u;
    const z = r * Math.sin(phi);
    out.push({
      x: x * STAR_FIELD_RADIUS,
      y: y * STAR_FIELD_RADIUS,
      z: z * STAR_FIELD_RADIUS
    });
  }
  return out;
}

/**
 * Per-phase visibility (0..1) for the whole field. Day is dark, dusk hints,
 * night is full. Unknown phases fall back to day so a bad id never leaves stars
 * blazing at noon.
 */
export const STAR_PHASE_VISIBILITY = Object.freeze({
  day: 0,
  dusk: 0.22,
  night: 1
});

export function starVisibility(phaseId) {
  const v = STAR_PHASE_VISIBILITY[phaseId];
  return typeof v === 'number' ? v : 0;
}

/**
 * Per-star twinkle multiplier (0..1-ish). Deterministic from index and time,
 * so the field breathes without Math.random. Combined sines keep it smooth.
 */
export function starTwinkle(index, time) {
  const a = Math.sin(time * 0.9 + index * 1.37);
  const b = Math.sin(time * 1.7 + index * 2.91);
  // Centre around 0.85 so stars never fully vanish mid-twinkle.
  return 0.85 + 0.1 + 0.05 * a + 0.05 * b;
}

/**
 * The world's base point size for the star material. Kept here rather than as a
 * bare literal in `world.js` so the material's size and the frozen-size helper
 * below are derived from one number and cannot drift apart on a later edit.
 */
export const STAR_BASE_SIZE = 0.9;

/**
 * The exact time-average of starTwinkle: 0.85 + 0.1, since both sines average
 * zero over a full cycle. Freezing the field at this multiplier makes the low
 * tier read as the same stars at their mean brightness rather than a dimmer,
 * smaller field.
 */
export const STAR_TWINKLE_MEAN = 0.95;

/**
 * The point size a star field rests at when it is not twinkling (the low tier).
 * It is `base * STAR_TWINKLE_MEAN` for any finite positive base, and falls back
 * to STAR_BASE_SIZE for anything hostile (missing, NaN, Infinity, zero or below,
 * non-number), so a bad call can never put a NaN or a negative size on the
 * material.
 */
export function starFrozenSize(base = STAR_BASE_SIZE) {
  const ok = typeof base === 'number' && Number.isFinite(base) && base > 0;
  const b = ok ? base : STAR_BASE_SIZE;
  return b * STAR_TWINKLE_MEAN;
}

/**
 * Per-star colour (plain {r, g, b} in 0..1). Most stars are white, with a
 * handful tinted cool or warm. Deterministic from index.
 */
export function starColor(index) {
  const rng = mulberry32(index * 7919 + 0x5a8279);
  const tint = rng();
  // Base white, nudged by tint.
  let r = 0.92 + rng() * 0.08;
  let g = 0.92 + rng() * 0.08;
  let b = 0.92 + rng() * 0.08;
  if (tint < 0.15) {
    // Cool blue-white.
    r -= 0.08; g -= 0.02; b += 0.1;
  } else if (tint > 0.88) {
    // Warm amber.
    r += 0.1; g += 0.04; b -= 0.12;
  }
  const clamp = (v) => Math.max(0, Math.min(1, v));
  return { r: clamp(r), g: clamp(g), b: clamp(b) };
}

/**
 * Per-star base size in world units (on the dome). Slight variation so the
 * field is not a uniform grid of identical dots.
 */
export function starSize(index) {
  const rng = mulberry32(index * 4099 + 0x1234abcd);
  return 0.5 + rng() * 0.7;
}

// --- Field preparation --------------------------------------------------
//
// The numbers above are what the world needs to know; the two helpers below
// turn them into the arrays a Three.js BufferGeometry is built from. They stay
// pure so the exact bytes that go to the GPU are unit-testable.

/**
 * Builds the three arrays a Points mesh needs: position (x, y, z per star),
 * color (r, g, b per star) and size (one float per star). Positions come from
 * starPositions(), colours and sizes are deterministic per index.
 */
export function buildStarField(count = STAR_COUNT, seed = STAR_SEED) {
  const positions = starPositions(count, seed);
  const n = positions.length;
  const position = new Float32Array(n * 3);
  const color = new Float32Array(n * 3);
  const size = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const p = positions[i];
    position[i * 3] = p.x;
    position[i * 3 + 1] = p.y;
    position[i * 3 + 2] = p.z;
    const c = starColor(i);
    color[i * 3] = c.r;
    color[i * 3 + 1] = c.g;
    color[i * 3 + 2] = c.b;
    size[i] = starSize(i);
  }
  return { position, color, size, count: n };
}

/**
 * The field's material opacity for a phase: the phase visibility, clamped to
 * 0..1. Unknown phases fall back to 0 so a bad id never leaves stars out.
 */
export function starFieldOpacity(phaseId) {
  return Math.max(0, Math.min(1, starVisibility(phaseId)));
}

/**
 * Which phase boundary (if any) the clock is currently crossing, and how far
 * through the crossing it is. The boundary at 180 wraps around to 0, so early-
 *  morning clocks are mapped forward into the window before measuring progress.
 *  Returns {from, to, u} with u eased 0..1 across the window, or null outside
 *  every window so callers can fall back to the plain phase value.
 */
function starTransition(seconds, window = STAR_BLEND_WINDOW) {
  const t = wrapClock(seconds);
  const half = window / 2;
  const trans = [
    { at: 70, from: 'day', to: 'dusk' },
    { at: 105, from: 'dusk', to: 'night' },
    { at: 180, from: 'night', to: 'day' },
  ];
  for (const tr of trans) {
    let dist = Math.abs(t - tr.at);
    if (tr.at === 180) dist = Math.min(Math.abs(t - 180), t);
    if (dist < half) {
      let pos = t;
      if (tr.at === 180 && t < half) pos = t + 180;
      const start = tr.at - half;
      const end = tr.at + half;
      const raw = (pos - start) / (end - start);
      const u = Math.min(1, Math.max(0, raw));
      const eased = u * u * (3 - 2 * u);
      return { from: tr.from, to: tr.to, u: eased };
    }
  }
  return null;
}

/**
 * Field opacity for an absolute clock time, blending across phase boundaries
 * instead of stepping. Halfway through a boundary window the value is eased
 * from the outgoing phase's opacity to the incoming one; outside windows it is
 * exactly the current phase's opacity. A non-finite clock reads as day (0), so
 * this never returns NaN.
 */
export function starFieldOpacityAt(seconds, window = STAR_BLEND_WINDOW) {
  if (!Number.isFinite(seconds)) {
    // A junk clock reads as midnight's twin: day, so the field is dark rather
    // than NaN or stuck mid-fade at the wrap boundary.
    return starFieldOpacity('day');
  }
  const tr = starTransition(seconds, window);
  if (tr === null) {
    return starFieldOpacity(phaseAt(wrapClock(seconds)).id);
  }
  const a = starFieldOpacity(tr.from);
  const b = starFieldOpacity(tr.to);
  return a + (b - a) * tr.u;
}
